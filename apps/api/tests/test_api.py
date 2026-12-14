import json
from pathlib import Path
from unittest.mock import patch
from uuid import UUID

import pytest

from rescuenet import create_app
from rescuenet.topology import SNAPSHOT, load_snapshot, validate

CANONICAL = Path(__file__).resolve().parents[3] / "network/topology.snapshot.json"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    return create_app().test_client()


def test_health_and_no_database(client):
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json["data"] == {"status": "ok"}
    ready = client.get("/api/v1/ready")
    assert ready.status_code == 503
    assert ready.json["error"]["code"] == "database_not_configured"
    assert UUID(health.json["meta"]["request_id"]) != UUID(ready.json["request_id"])


def test_readiness_probe_unit(client):
    client.application.config["DATABASE_URL"] = "test-only"
    with patch("rescuenet.transaction") as connect:
        conn = connect.return_value.__enter__.return_value
        conn.exec_driver_sql.return_value.scalar_one.return_value = 1
        response = client.get("/api/v1/ready")
        conn.exec_driver_sql.assert_called_once_with("SELECT 1")
        assert response.status_code == 200
        assert response.json["data"]["status"] == "ready"


def test_invalid_database_url_redacted(client):
    client.application.config["DATABASE_URL"] = "invalid-private-dsn"
    response = client.get("/api/v1/ready")
    assert response.status_code == 503
    assert response.json["error"]["code"] == "database_unavailable"
    assert b"private-dsn" not in response.data


def test_topology(client):
    assert CANONICAL.read_bytes() == SNAPSHOT.read_bytes()
    expected = load_snapshot(CANONICAL)
    response = client.get("/api/v1/topology")
    assert response.status_code == 200
    assert response.json["data"] == expected
    assert response.json["meta"]["source"] == "saved_packet_tracer_snapshot"
    assert expected["source"]["runtime_verified"] is False
    assert {
        i["dot1q"]
        for n in expected["nodes"]
        for i in n.get("saved_interfaces", [])
        if "dot1q" in i
    } == {"10", "11", "20", "21", "30", "31", "40", "41"}
    for field in [b'"password"', b'"username"', b'"credentials"', b"<?xml"]:
        assert field not in response.data.lower()


@pytest.mark.parametrize(
    "collection,key,value",
    [
        ("nodes", "id", "HOp1"),
        ("links", "id", "link-02"),
        ("nodes", "type", "Power Distribution Device"),
        ("links", "target", "unknown"),
        ("links", "target", "Power Distribution Device0"),
        ("links", "backup", True),
    ],
)
def test_invalid_graph(collection, key, value):
    data = json.loads(CANONICAL.read_bytes())
    data[collection][0][key] = value
    with pytest.raises(ValueError):
        validate(data)


@pytest.mark.parametrize("raw", [None, b"{", CANONICAL.read_bytes() + b" "])
def test_untrusted_snapshot_fails_closed(tmp_path, raw):
    path = tmp_path / "snapshot.json"
    if raw is not None:
        path.write_bytes(raw)
    client = create_app(path).test_client()
    assert client.get("/api/v1/health").status_code == 200
    for route in ["topology", "ready"]:
        response = client.get(f"/api/v1/{route}")
        assert response.status_code == 503
        assert response.json["error"]["code"] == "snapshot_unavailable"


def test_only_known_reads(client):
    for method, path, status in [("POST", "topology", 405), ("GET", "missing", 404)]:
        response = client.open(f"/api/v1/{path}", method=method)
        assert response.status_code == status
        assert response.json["error"]["code"] == f"http_{status}"


def test_openapi_routes_and_status_codes(client):
    contract = json.loads((SNAPSHOT.parents[1] / "openapi.json").read_bytes())
    paths = contract["paths"]
    base = contract["servers"][0]["url"]
    assert {base + path for path in paths} <= {
        rule.rule for rule in client.application.url_map.iter_rules()
    }
    for path, operations in paths.items():
        assert list(operations) == ["get"]
        response = client.get(base + path)
        assert str(response.status_code) in operations["get"]["responses"]
