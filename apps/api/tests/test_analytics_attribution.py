from conftest import BASE, headers


def _post(client, session, path, body, key):
    return client.post(
        f"{BASE}{path}",
        json=body,
        headers=headers(session["csrf_token"], key),
    )


def _patch(client, session, link_id, disabled, revision, key):
    return client.patch(
        f"{BASE}/topology/links/{link_id}",
        json={"disabled": disabled, "expected_revision": revision},
        headers=headers(session["csrf_token"], key),
    )


def _report_medical(client, session, description, key):
    r = _post(
        client,
        session,
        "/incidents",
        {
            "type": "medical",
            "site": "hospital",
            "affected_count": 100,
            "immediate_danger": True,
            "hazard_active": True,
            "infrastructure_blocked": True,
            "description": description,
        },
        key,
    )
    assert r.status_code == 201, r.json
    return r.json["data"]


def _dispatch_and_ack_all(client, session, incident, prefix):
    d = _post(
        client,
        session,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": incident["version"]},
        f"{prefix}-dispatch",
    )
    assert d.status_code == 200, d.json
    version = d.json["data"]["version"]
    for idx, notif in enumerate(incident["notifications"]):
        a = _post(
            client,
            session,
            f"/incidents/{incident['id']}/notifications/{notif['id']}/ack",
            {"expected_version": version},
            f"{prefix}-ack-{idx}",
        )
        assert a.status_code == 200, a.json
        version = a.json["data"]["incident_version"]
    return version


def test_two_identical_hospital_incidents_attribution_and_metric_truth(start):
    client, session = start(seed=77)
    inc1 = _report_medical(client, session, "North hall", "inc1")
    inc2 = _report_medical(client, session, "South hall", "inc2")
    _dispatch_and_ack_all(client, session, inc1, "inc1")
    _dispatch_and_ack_all(client, session, inc2, "inc2")

    res = client.get(f"{BASE}/analytics")
    assert res.status_code == 200, res.json
    data = res.json["data"]

    assert data["metric_scopes"]["communications"] == "filtered_incident_cohort"
    assert data["incidents"]["total"] == 2
    assert data["delivery_attempts"]["total"] == 4
    assert data["delivery_attempts"]["succeeded"] == 4
    assert data["delivery_attempts"]["denominator"] == 4
    assert data["delivery_attempts"]["success_rate"] == 1.0

    # S6.4 backend semantics: status='acknowledged' replaces status='delivered'.
    assert data["notifications"]["total"] == 4
    assert data["notifications"]["by_status"]["delivered"] == 0
    assert data["notifications"]["by_status"]["acknowledged"] == 4
    assert data["notifications"]["delivered_total"] == 4
    assert data["notifications"]["awaiting_reply_count"] == 0
    assert data["notifications"]["replied_count"] == 4

    assert data["response_time"]["average_sim_s"] is None
    assert data["response_time"]["included_count"] == 0
    assert data["response_time"]["excluded_unresponded_count"] == 2

    comms = data["communications"]
    assert len(comms) == 8
    assert [c["event_seq"] for c in comms] == sorted(c["event_seq"] for c in comms)

    inc1_comms = [c for c in comms if c["incident_id"] == inc1["id"]]
    inc2_comms = [c for c in comms if c["incident_id"] == inc2["id"]]
    assert len(inc1_comms) == 4
    assert len(inc2_comms) == 4
    assert {c["incident_location"] for c in inc1_comms} == {"Hospital"}
    assert {c["incident_description"] for c in inc1_comms} == {"North hall"}
    assert {c["incident_location"] for c in inc2_comms} == {"Hospital"}
    assert {c["incident_description"] for c in inc2_comms} == {"South hall"}
    assert {c["direction"] for c in inc1_comms} == {"delivery", "acknowledgment"}
    assert {c["outcome"] for c in inc1_comms} == {"delivered", "acknowledged"}
    assert {
        c["attempt_number"] for c in inc1_comms if c["direction"] == "delivery"
    } == {1}
    assert all(
        c["attempt_number"] is None
        for c in inc1_comms
        if c["direction"] == "acknowledgment"
    )


def test_partial_ack_failed_attempt_and_retry_communications(start):
    client, session = start(seed=88)
    assert _patch(client, session, "link-26", True, 0, "p1").status_code == 200
    assert _patch(client, session, "link-33", True, 1, "p2").status_code == 200

    inc = _post(
        client,
        session,
        "/incidents",
        {
            "type": "fire",
            "site": "hospital",
            "affected_count": 6,
            "immediate_danger": True,
            "hazard_active": True,
            "infrastructure_blocked": False,
            "description": "West wing",
        },
        "fire-inc",
    ).json["data"]
    disp = _post(
        client,
        session,
        f"/incidents/{inc['id']}/dispatch",
        {"expected_version": inc["version"]},
        "fire-disp",
    )
    assert disp.status_code == 200, disp.json
    version = disp.json["data"]["version"]

    fire_notif = next(n for n in inc["notifications"] if n["department_id"] == "fire")
    hosp_notif = next(
        n for n in inc["notifications"] if n["department_id"] == "hospital"
    )
    ack = _post(
        client,
        session,
        f"/incidents/{inc['id']}/notifications/{fire_notif['id']}/ack",
        {"expected_version": version},
        "fire-ack",
    )
    assert ack.status_code == 200, ack.json
    version = ack.json["data"]["incident_version"]

    assert _patch(client, session, "link-26", False, 2, "p3").status_code == 200
    assert _patch(client, session, "link-33", False, 3, "p4").status_code == 200
    retry = _post(
        client,
        session,
        f"/incidents/{inc['id']}/notifications/{hosp_notif['id']}/retry",
        {"expected_version": version},
        "hosp-retry",
    )
    assert retry.status_code == 200, retry.json

    data = client.get(f"{BASE}/analytics").json["data"]
    assert data["delivery_attempts"]["total"] == 4
    assert data["delivery_attempts"]["succeeded"] == 3
    assert data["delivery_attempts"]["unreachable"] == 1
    assert data["delivery_attempts"]["success_rate"] == 0.75

    assert data["notifications"]["total"] == 3
    assert data["notifications"]["delivered_total"] == 3
    assert data["notifications"]["replied_count"] == 1
    assert data["notifications"]["awaiting_reply_count"] == 2
    assert data["notifications"]["by_status"]["acknowledged"] == 1
    assert data["notifications"]["by_status"]["delivered"] == 2

    comms = data["communications"]
    assert len(comms) == 5
    hosp_comms = [c for c in comms if c["department_id"] == "hospital"]
    assert [(c["attempt_number"], c["outcome"]) for c in hosp_comms] == [
        (1, "unreachable"),
        (2, "delivered"),
    ]
    fire_acks = [c for c in comms if c["direction"] == "acknowledgment"]
    assert len(fire_acks) == 1
    assert fire_acks[0]["department_id"] == "fire"
    assert fire_acks[0]["incident_description"] == "West wing"


def test_unsent_empty_cohort_cross_session_and_formula_strings(app, start):
    client_a, session_a = start(seed=91)
    empty_a = client_a.get(f"{BASE}/analytics").json["data"]
    assert empty_a["delivery_attempts"]["denominator"] == 0
    assert empty_a["delivery_attempts"]["success_rate"] is None
    assert empty_a["notifications"]["delivered_total"] == 0
    assert empty_a["communications"] == []

    unsent = _report_medical(client_a, session_a, "Unsent lobby", "a-unsent")
    unsent_data = client_a.get(f"{BASE}/analytics").json["data"]
    assert unsent_data["incidents"]["total"] == 1
    assert unsent_data["delivery_attempts"]["denominator"] == 0
    assert unsent_data["delivery_attempts"]["success_rate"] is None
    assert unsent_data["communications"] == []

    formula_desc = (
        '=HYPERLINK("http://example.invalid") +cmd|calc <script>alert(1)</script>'
    )
    client_b = app.test_client()
    sb_res = client_b.post(
        f"{BASE}/sessions",
        json={"seed": 92},
        headers=headers("create", "b-session"),
    )
    assert sb_res.status_code == 201, sb_res.json
    session_b = sb_res.json["data"]
    inc_b = _report_medical(client_b, session_b, formula_desc, "b-report")
    _dispatch_and_ack_all(client_b, session_b, inc_b, "b-disp")

    data_b = client_b.get(f"{BASE}/analytics").json["data"]
    assert {c["incident_id"] for c in data_b["communications"]} == {inc_b["id"]}
    assert unsent["id"] not in {c["incident_id"] for c in data_b["communications"]}
    assert all(
        c["incident_description"] == formula_desc for c in data_b["communications"]
    )

    # Cohort filter excludes other incident types from communications[]
    assert (
        client_b.get(f"{BASE}/analytics?type=fire").json["data"]["communications"] == []
    )
    # Session A still sees zero communications and cannot see Session B's incident
    data_a_after = client_a.get(f"{BASE}/analytics").json["data"]
    assert data_a_after["communications"] == []
    assert data_a_after["incidents"]["total"] == 1
