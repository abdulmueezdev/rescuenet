import json
from datetime import datetime
from pathlib import Path

from conftest import BASE, headers
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry

from rescuenet.domain import generate

CONTRACT = json.loads((Path(__file__).parents[1] / "openapi.json").read_text())
FORMATS = FormatChecker()


@FORMATS.checks("date-time", raises=ValueError)
def timezone_present(value):
    return (
        isinstance(value, str)
        and datetime.fromisoformat(value).utcoffset().total_seconds() == 0
    )


def validate(schema, payload):
    schema = {"components": CONTRACT["components"], **schema}
    Draft202012Validator(schema, registry=Registry(), format_checker=FORMATS).validate(
        payload
    )


def test_openapi_routes_and_status_codes(app):
    assert CONTRACT["servers"] == [{"url": BASE}]
    paths = CONTRACT["paths"]
    assert {
        (BASE + path, method) for path, methods in paths.items() for method in methods
    } == {
        (
            rule.rule.replace("<uuid:incident_id>", "{id}")
            .replace("<uuid:notification_id>", "{nid}")
            .replace("<link_id>", "{id}")
            .replace("<lesson>", "{lesson}"),
            method.lower(),
        )
        for rule in app.url_map.iter_rules()
        for method in rule.methods
        if method in ("GET", "POST", "PATCH")
    }
    for schema in CONTRACT["components"]["schemas"].values():
        Draft202012Validator.check_schema(schema)
    for methods in paths.values():
        for spec in methods.values():
            for param in spec.get("parameters", []):
                Draft202012Validator.check_schema(param["schema"])
            for response in spec["responses"].values():
                Draft202012Validator.check_schema(
                    response["content"]["application/json"]["schema"]
                )


def test_every_response(app, owner):
    client = app.test_client()
    covered = set()
    token = "create"

    def check(
        path, body=None, status=200, incident=None, notification=None, method=None
    ):
        method = method or ("post" if body is not None else "get")
        spec = CONTRACT["paths"][path][method]
        kwargs = {}
        if body is not None:
            if status < 400:
                validate(
                    spec["requestBody"]["content"]["application/json"]["schema"], body
                )
            kwargs = {"json": body, "headers": headers(token)}
        response = client.open(
            BASE + path.format(id=incident, nid=notification, lesson="ospf"),
            method=method.upper(),
            **kwargs,
        )
        assert response.status_code == status
        assert response.is_json and response.cache_control.no_store
        response_key = str(status) if status < 400 else "default"
        schema = spec["responses"][response_key]["content"]["application/json"][
            "schema"
        ]
        validate(schema, response.json)
        if status < 400:
            covered.add(spec["operationId"])
            return response.json["data"]

    check("/health")
    check("/ready")
    check("/topology")
    check("/session", status=401)
    token = check("/sessions", {"seed": 42}, 201)["csrf_token"]
    check("/session")
    topo_state = check("/topology/state")
    check(
        "/topology/links/{id}",
        {"disabled": True, "expected_revision": topo_state["topology_revision"]},
        incident="link-26",
        method="patch",
    )
    check(
        "/network/trace",
        {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
    )
    check("/labs/{lesson}/trace", {"scenario": "hospital"})
    check("/departments")
    check("/incidents", {}, 422)
    row = check("/incidents", generate(0, 0, "fire_multi")[1], 201)
    check("/incidents/generate", {}, 201)
    check("/incidents")
    check("/incidents/{id}", incident=row["id"])
    check(
        "/incidents/{id}/notifications/{nid}/ack",
        {"expected_version": 1},
        409,
        incident=row["id"],
        notification=row["notifications"][0]["id"],
    )
    check(
        "/topology/links/{id}",
        {"disabled": True, "expected_revision": 1},
        incident="link-33",
        method="patch",
    )
    dispatched = check(
        "/incidents/{id}/dispatch",
        {"expected_version": 1},
        incident=row["id"],
    )
    assert dispatched["status"] == "dispatching"
    hospital_nid = next(
        n["id"] for n in row["notifications"] if n["department_id"] == "hospital"
    )
    check(
        "/incidents/{id}/notifications/{nid}/ack",
        {"expected_version": dispatched["version"]},
        409,
        incident=row["id"],
        notification=hospital_nid,
    )
    check(
        "/topology/links/{id}",
        {"disabled": False, "expected_revision": 2},
        incident="link-33",
        method="patch",
    )
    retried = check(
        "/incidents/{id}/notifications/{nid}/retry",
        {"expected_version": dispatched["version"]},
        incident=row["id"],
        notification=hospital_nid,
    )
    assert retried["status"] == "delivered"
    incident_version = retried["incident_version"]
    for notification in row["notifications"]:
        check(
            "/incidents/{id}/notifications/{nid}/ack",
            {"expected_version": incident_version},
            incident=row["id"],
            notification=notification["id"],
        )
        incident_version += 1
    dispatched = check(
        "/incidents/{id}/dispatch",
        {"expected_version": incident_version},
        incident=row["id"],
    )
    incident_version = dispatched["version"]
    responding = check(
        "/incidents/{id}/transition",
        {"expected_version": incident_version, "target": "responding"},
        incident=row["id"],
    )
    session_version = check("/session")["version"]
    check(
        "/simulation/step",
        {"expected_version": session_version, "seconds": 1},
    )
    check(
        "/incidents/{id}/transition",
        {"expected_version": responding["version"], "target": "resolved"},
        incident=row["id"],
    )
    check("/analytics")
    check("/events")
    session_version = check("/session")["version"]
    check("/session/reset", {"expected_version": session_version})
    app.config["DATABASE_URL"] = ""
    check("/ready", status=503)
    assert covered == {
        spec["operationId"]
        for methods in CONTRACT["paths"].values()
        for spec in methods.values()
    }
