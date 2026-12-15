from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier

import psycopg
from conftest import BASE, headers

from rescuenet import incidents as incidents_api
from rescuenet.domain import generate


def _post(client, session, path, body, key=None):
    return client.post(
        BASE + path,
        json=body,
        headers=headers(session["csrf_token"], key),
    )


def _patch(client, session, link_id, disabled, rev, key=None):
    return client.patch(
        f"{BASE}/topology/links/{link_id}",
        json={"disabled": disabled, "expected_revision": rev},
        headers=headers(session["csrf_token"], key),
    )


def _step(client, session, expected_version, seconds, key=None):
    res = _post(
        client,
        session,
        "/simulation/step",
        {"expected_version": expected_version, "seconds": seconds},
        key,
    )
    assert res.status_code == 200, res.json
    return res.json["data"]


def _report_scenario(client, session, scenario, key=None):
    res = _post(client, session, "/incidents/generate", {"scenario": scenario}, key=key)
    assert res.status_code == 201, res.json
    return res.json["data"]


def _notif(detail_or_inc, dept):
    return next(n for n in detail_or_inc["notifications"] if n["department_id"] == dept)


def test_scenario_a_complete_public_emergency_lifecycle_and_analytics(start, owner):
    client, session = start(seed=77)
    inc = _report_scenario(client, session, "disaster_critical")
    inc_id = inc["id"]
    assert all(n["status"] == "pending" for n in inc["notifications"])

    # Step 1: initial dispatch delivers all 4 notifications without allocating yet.
    d1 = _post(
        client, session, f"/incidents/{inc_id}/dispatch", {"expected_version": 1}
    )
    assert d1.status_code == 200, d1.json
    d1_data = d1.json["data"]
    assert d1_data["topology_revision"] == 0
    assert len(d1_data["delivery_attempts"]) == 4
    assert all(a["status"] == "delivered" for a in d1_data["delivery_attempts"])
    assert all(r["newly_allocated_units"] == 0 for r in d1_data["resources"])
    assert all(
        r["shortage_reason"] == "notification_not_acknowledged"
        for r in d1_data["resources"]
    )

    detail = client.get(f"{BASE}/incidents/{inc_id}").json["data"]
    for n in detail["notifications"]:
        assert n["status"] == "delivered"
        assert n["attempt_count"] == 1
        assert n["path_trace"]["proxy_protocol"] == "icmp"
        assert n["path_trace"]["topology_revision"] == 0
        assert n["path_trace"]["model_provenance"]["runtime_verified"] is False
        assert n["ack_trace"] is None

    # Acknowledge all 4 delivered notifications sequentially.
    ver = d1_data["version"]
    for n in sorted(detail["notifications"], key=lambda x: x["department_id"]):
        ack = _post(
            client,
            session,
            f"/incidents/{inc_id}/notifications/{n['id']}/ack",
            {"expected_version": ver},
        )
        assert ack.status_code == 200, ack.json
        assert ack.json["data"]["ack_trace"]["outcome"] == "permitted"
        ver = ack.json["data"]["incident_version"]

    # Step 2: dispatch again allocates all required demand without re-attempting delivery.
    d2 = _post(
        client, session, f"/incidents/{inc_id}/dispatch", {"expected_version": ver}
    )
    assert d2.status_code == 200, d2.json
    d2_data = d2.json["data"]
    assert d2_data["delivery_attempts"] == []
    assert {
        (r["department_id"], r["resource_kind"]): r["newly_allocated_units"]
        for r in d2_data["resources"]
    } == {
        ("fire", "fire_engine"): 1,
        ("hospital", "ambulance"): 1,
        ("police", "patrol"): 1,
        ("rescue", "rescue_team"): 2,
    }
    ver = d2_data["version"]

    # Advance simulation clock -> responding -> advance clock -> resolved.
    sess_ver = client.get(f"{BASE}/session").json["data"]["version"]
    _step(client, session, sess_ver, 15)
    resp = _post(
        client,
        session,
        f"/incidents/{inc_id}/transition",
        {"expected_version": ver, "target": "responding"},
    )
    assert resp.status_code == 200, resp.json
    assert resp.json["data"]["responded_sim_s"] == 15
    ver = resp.json["data"]["version"]

    _step(client, session, client.get(f"{BASE}/session").json["data"]["version"], 25)
    resolved = _post(
        client,
        session,
        f"/incidents/{inc_id}/transition",
        {"expected_version": ver, "target": "resolved"},
    )
    assert resolved.status_code == 200, resolved.json
    res_data = resolved.json["data"]
    assert res_data["status"] == "resolved"
    assert res_data["resolved_sim_s"] == 40
    assert all(a["status"] == "released" for a in res_data["allocations"])

    depts = {d["id"]: d for d in client.get(f"{BASE}/departments").json["data"]}
    assert {k: d["available"] for k, d in depts.items()} == {
        "hospital": 4,
        "police": 4,
        "fire": 3,
        "rescue": 3,
    }

    analytics = client.get(f"{BASE}/analytics").json["data"]
    assert analytics["incidents"]["total"] == 1
    assert analytics["incidents"]["resolved_count"] == 1
    assert analytics["notifications"]["by_status"]["acknowledged"] == 4
    assert analytics["delivery_attempts"]["total"] == 4
    assert analytics["delivery_attempts"]["succeeded"] == 4
    assert analytics["delivery_attempts"]["failed"] == 0
    assert analytics["delivery_attempts"]["denominator"] == 4
    assert analytics["delivery_attempts"]["success_rate"] == 1.0
    assert analytics["response_time"]["average_sim_s"] == 15.0
    assert analytics["response_time"]["included_count"] == 1
    assert analytics["response_time"]["excluded_unresponded_count"] == 0
    assert analytics["sim_time_s"] == 40


def test_scenario_b_and_e_backup_failover_and_return_path_ack(start):
    client, session = start()
    assert _patch(client, session, "link-26", True, 0).status_code == 200

    inc = _report_scenario(client, session, "medical_small")
    d1 = _post(
        client, session, f"/incidents/{inc['id']}/dispatch", {"expected_version": 1}
    )
    assert d1.status_code == 200
    att = d1.json["data"]["delivery_attempts"][0]
    assert att["status"] == "delivered"
    assert att["topology_revision"] == 1
    assert att["route_cost"] == 101
    assert att["uses_backup"] is True
    assert "PRouter" in att["path_trace"]["logical_path"]
    assert "link-33" in att["path_trace"]["physical_links"]
    event_page = client.get(f"{BASE}/events?limit=100").json["data"]
    delivery_event = next(
        item
        for item in event_page["items"]
        if item["event_type"] == "notification_delivery_attempted"
        and item["payload"]["notification_id"] == att["notification_id"]
    )
    assert delivery_event["payload"]["path_trace"] == att["path_trace"]

    # Scenario E: break remaining backup return path after delivery -> ack blocked with 409.
    assert _patch(client, session, "link-33", True, 1).status_code == 200
    nid = att["notification_id"]
    blocked_ack = _post(
        client,
        session,
        f"/incidents/{inc['id']}/notifications/{nid}/ack",
        {"expected_version": d1.json["data"]["version"]},
    )
    assert blocked_ack.status_code == 409
    assert blocked_ack.json["error"]["code"] == "ack_return_path_unavailable"

    # Historical delivery remains delivered & preserves revision 1 trace.
    after_block = client.get(f"{BASE}/incidents/{inc['id']}").json["data"]
    assert after_block["notifications"][0]["status"] == "delivered"
    assert after_block["notifications"][0]["path_trace"]["topology_revision"] == 1

    # Restore primary link-26 -> ack succeeds at revision 3 without overwriting path_trace.
    assert _patch(client, session, "link-26", False, 2).status_code == 200
    ack = _post(
        client,
        session,
        f"/incidents/{inc['id']}/notifications/{nid}/ack",
        {"expected_version": d1.json["data"]["version"]},
    )
    assert ack.status_code == 200
    ack_data = ack.json["data"]
    assert ack_data["topology_revision"] == 3
    assert ack_data["ack_trace"]["topology_revision"] == 3
    assert ack_data["ack_trace"]["route_cost"] == 1
    assert ack_data["ack_trace"]["uses_backup"] is False
    event_page = client.get(f"{BASE}/events?limit=100").json["data"]
    acknowledgment_event = next(
        item
        for item in event_page["items"]
        if item["event_type"] == "notification_acknowledged"
        and item["payload"]["notification_id"] == nid
    )
    assert acknowledgment_event["payload"]["ack_trace"] == ack_data["ack_trace"]

    final_detail = client.get(f"{BASE}/incidents/{inc['id']}").json["data"]
    notif = final_detail["notifications"][0]
    assert notif["path_trace"]["topology_revision"] == 1
    assert notif["path_trace"]["route_cost"] == 101
    assert notif["ack_trace"]["topology_revision"] == 3


def test_scenario_c_and_d_disconnection_core_failure_and_retry(start):
    client, session = start()
    # Scenario C: complete Hospital disconnection (link-26 + link-33).
    assert _patch(client, session, "link-26", True, 0).status_code == 200
    assert _patch(client, session, "link-33", True, 1).status_code == 200
    med = _report_scenario(client, session, "medical_small")
    hosp_nid = med["notifications"][0]["id"]

    d1 = _post(
        client, session, f"/incidents/{med['id']}/dispatch", {"expected_version": 1}
    )
    assert d1.status_code == 200
    assert d1.json["data"]["delivery_attempts"][0]["status"] == "unreachable"
    assert d1.json["data"]["resources"][0]["newly_allocated_units"] == 0
    assert (
        d1.json["data"]["resources"][0]["shortage_reason"] == "notification_unreachable"
    )
    assert (
        _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{hosp_nid}/ack",
            {"expected_version": 2},
        ).status_code
        == 409
    )

    # Restore backup link-33 and retry -> delivered via backup route cost 101.
    assert _patch(client, session, "link-33", False, 2).status_code == 200
    retry = _post(
        client,
        session,
        f"/incidents/{med['id']}/notifications/{hosp_nid}/retry",
        {"expected_version": 2},
    )
    assert retry.status_code == 200, retry.json
    r_data = retry.json["data"]
    assert r_data["status"] == "delivered"
    assert r_data["attempt_count"] == 2
    assert r_data["topology_revision"] == 3
    assert r_data["path_trace"]["uses_backup"] is True
    assert r_data["path_trace"]["route_cost"] == 101

    ack = _post(
        client,
        session,
        f"/incidents/{med['id']}/notifications/{hosp_nid}/ack",
        {"expected_version": r_data["incident_version"]},
    )
    assert ack.status_code == 200
    d2 = _post(
        client,
        session,
        f"/incidents/{med['id']}/dispatch",
        {"expected_version": ack.json["data"]["incident_version"]},
    )
    assert d2.status_code == 200
    assert d2.json["data"]["resources"][0]["newly_allocated_units"] == 1

    # Scenario D: core failure (link-30) isolates all 4 departments.
    assert _patch(client, session, "link-26", False, 3).status_code == 200
    assert _patch(client, session, "link-30", True, 4).status_code == 200
    dis = _report_scenario(client, session, "disaster_critical")
    dis_d1 = _post(
        client, session, f"/incidents/{dis['id']}/dispatch", {"expected_version": 1}
    )
    assert dis_d1.status_code == 200
    assert all(
        a["status"] == "unreachable" for a in dis_d1.json["data"]["delivery_attempts"]
    )
    assert all(
        r["newly_allocated_units"] == 0 for r in dis_d1.json["data"]["resources"]
    )

    # Restore core link-30 and retry each department.
    assert _patch(client, session, "link-30", False, 5).status_code == 200
    ver = dis_d1.json["data"]["version"]
    for n in sorted(dis["notifications"], key=lambda x: x["department_id"]):
        ret = _post(
            client,
            session,
            f"/incidents/{dis['id']}/notifications/{n['id']}/retry",
            {"expected_version": ver},
        )
        assert ret.status_code == 200
        assert ret.json["data"]["status"] == "delivered"
        assert ret.json["data"]["path_trace"]["route_cost"] == 1
        ver = ret.json["data"]["incident_version"]


def test_scenario_f_and_g_allocation_reachability_and_concurrent_engines(
    app, start, owner
):
    client, session = start()
    # Scenario F: deliver and ack fire_multi, then isolate Hospital before allocating.
    fire = _report_scenario(client, session, "fire_multi")
    d1 = _post(
        client, session, f"/incidents/{fire['id']}/dispatch", {"expected_version": 1}
    )
    ver = d1.json["data"]["version"]
    for n in sorted(fire["notifications"], key=lambda x: x["department_id"]):
        ack = _post(
            client,
            session,
            f"/incidents/{fire['id']}/notifications/{n['id']}/ack",
            {"expected_version": ver},
        )
        assert ack.status_code == 200
        ver = ack.json["data"]["incident_version"]

    assert _patch(client, session, "link-26", True, 0).status_code == 200
    assert _patch(client, session, "link-33", True, 1).status_code == 200
    d2 = _post(
        client, session, f"/incidents/{fire['id']}/dispatch", {"expected_version": ver}
    )
    assert d2.status_code == 200
    by_dept = {r["department_id"]: r for r in d2.json["data"]["resources"]}
    assert by_dept["hospital"]["newly_allocated_units"] == 0
    assert by_dept["hospital"]["shortage_reason"] == "current_network_unreachable"
    assert by_dept["fire"]["newly_allocated_units"] == 2
    assert by_dept["rescue"]["newly_allocated_units"] == 1

    # Existing active allocations and acknowledgment stay preserved; restore allocates Hospital.
    assert _patch(client, session, "link-26", False, 2).status_code == 200
    assert _patch(client, session, "link-33", False, 3).status_code == 200
    d3 = _post(
        client,
        session,
        f"/incidents/{fire['id']}/dispatch",
        {"expected_version": d2.json["data"]["version"]},
    )
    assert d3.status_code == 200
    assert all(r["outstanding_units"] == 0 for r in d3.json["data"]["resources"])

    # Clean up via cancellation before checking partial allocation + network outage preservation.
    cancel = _post(
        client,
        session,
        f"/incidents/{fire['id']}/transition",
        {"expected_version": d3.json["data"]["version"], "target": "cancelled"},
    )
    assert cancel.status_code == 200

    # Partial allocation (1 of 2 engines) + subsequent fire network outage preserves active unit.
    owner.execute(
        "UPDATE resource_pools SET capacity=1 WHERE session_id=%s AND department_id='fire'",
        (session["id"],),
    )
    partial = _report_scenario(client, session, "fire_multi", key="part-gen")
    p_d1 = _post(
        client, session, f"/incidents/{partial['id']}/dispatch", {"expected_version": 1}
    ).json["data"]
    fire_nid = _notif(partial, "fire")["id"]
    p_ack = _post(
        client,
        session,
        f"/incidents/{partial['id']}/notifications/{fire_nid}/ack",
        {"expected_version": p_d1["version"]},
    ).json["data"]
    p_d2 = _post(
        client,
        session,
        f"/incidents/{partial['id']}/dispatch",
        {"expected_version": p_ack["incident_version"]},
    ).json["data"]
    fire_row = next(r for r in p_d2["resources"] if r["department_id"] == "fire")
    assert (fire_row["newly_allocated_units"], fire_row["outstanding_units"]) == (1, 1)
    assert fire_row["shortage_reason"] == "insufficient_capacity"

    owner.execute(
        "UPDATE resource_pools SET capacity=3 WHERE session_id=%s AND department_id='fire'",
        (session["id"],),
    )
    assert _patch(client, session, "link-28", True, 4).status_code == 200
    assert _patch(client, session, "link-34", True, 5).status_code == 200
    p_d3 = _post(
        client,
        session,
        f"/incidents/{partial['id']}/dispatch",
        {"expected_version": p_d2["version"]},
    ).json["data"]
    fire_row3 = next(r for r in p_d3["resources"] if r["department_id"] == "fire")
    assert fire_row3["previously_allocated_units"] == 1
    assert fire_row3["newly_allocated_units"] == 0
    assert fire_row3["outstanding_units"] == 1
    assert fire_row3["shortage_reason"] == "current_network_unreachable"

    assert _patch(client, session, "link-28", False, 6).status_code == 200
    assert _patch(client, session, "link-34", False, 7).status_code == 200
    p_d4 = _post(
        client,
        session,
        f"/incidents/{partial['id']}/dispatch",
        {"expected_version": p_d3["version"]},
    ).json["data"]
    fire_row4 = next(r for r in p_d4["resources"] if r["department_id"] == "fire")
    assert (
        fire_row4["previously_allocated_units"],
        fire_row4["newly_allocated_units"],
    ) == (1, 1)
    assert fire_row4["outstanding_units"] == 0
    assert (
        _post(
            client,
            session,
            f"/incidents/{partial['id']}/transition",
            {"expected_version": p_d4["version"], "target": "cancelled"},
        ).status_code
        == 200
    )

    # Scenario G: two critical fire incidents race concurrently for the 3 pool fire engines.
    inc_a = _report_scenario(client, session, "fire_multi", key="gen-a")
    inc_b = _report_scenario(client, session, "fire_multi", key="gen-b")
    vers = {}
    for row in (inc_a, inc_b):
        first = _post(
            client, session, f"/incidents/{row['id']}/dispatch", {"expected_version": 1}
        ).json["data"]
        v = first["version"]
        for n in row["notifications"]:
            v = _post(
                client,
                session,
                f"/incidents/{row['id']}/notifications/{n['id']}/ack",
                {"expected_version": v},
            ).json["data"]["incident_version"]
        vers[row["id"]] = v

    cookie = client.get_cookie("rescuenet", path=BASE).value
    barrier = Barrier(2)

    def compete(row):
        c = app.test_client()
        c.set_cookie("rescuenet", cookie, path=BASE)
        barrier.wait(timeout=10)
        return _post(
            c,
            session,
            f"/incidents/{row['id']}/dispatch",
            {"expected_version": vers[row["id"]]},
            f"compete-{row['id']}",
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(compete, (inc_a, inc_b)))
    assert [r.status_code for r in results] == [200, 200]
    engines = [
        next(
            x
            for x in r.json["data"]["resources"]
            if x["resource_kind"] == "fire_engine"
        )
        for r in results
    ]
    assert sum(x["newly_allocated_units"] for x in engines) == 3
    shortage = next(x for x in engines if x["outstanding_units"] > 0)
    assert shortage["outstanding_units"] == 1
    assert shortage["shortage_reason"] == "insufficient_capacity"


def test_scenario_h_blocked_exhaustion_security_concurrency_rollback_and_analytics(
    app, start, owner, monkeypatch
):
    client, session = start(seed=99)

    # 1. Controlled blocked_by_acl and unsupported delivery behavior
    assert _patch(client, session, "link-26", True, 0).status_code == 200
    assert _patch(client, session, "link-33", True, 1).status_code == 200
    med = _report_scenario(client, session, "medical_small")
    nid = med["notifications"][0]["id"]

    real_trace = incidents_api.trace_packet

    def mock_blocked(*args, **kwargs):
        tr = real_trace(*args, **kwargs)
        tr["outcome"] = "blocked_by_acl"
        tr["acl"]["decision"] = "deny"
        tr["acl"]["matched_rule"] = "deny ip any any (controlled test)"
        return tr

    with monkeypatch.context() as mp:
        mp.setattr(incidents_api, "trace_packet", mock_blocked)
        b_disp = _post(
            client, session, f"/incidents/{med['id']}/dispatch", {"expected_version": 1}
        )
    assert b_disp.status_code == 200
    assert b_disp.json["data"]["delivery_attempts"][0]["status"] == "blocked"
    assert (
        b_disp.json["data"]["resources"][0]["shortage_reason"] == "notification_blocked"
    )

    def mock_unsupported(*args, **kwargs):
        tr = real_trace(*args, **kwargs)
        tr["outcome"] = "unsupported"
        return tr

    with monkeypatch.context() as mp:
        mp.setattr(incidents_api, "trace_packet", mock_unsupported)
        u_retry = _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": 2},
        )
        u_disp = _post(
            client,
            session,
            f"/incidents/{_report_scenario(client, session, 'medical_small')['id']}/dispatch",
            {"expected_version": 1},
        )
    assert u_retry.status_code == 422
    assert u_retry.json["error"]["code"] == "unsupported_delivery_model"
    assert u_disp.status_code == 422
    assert u_disp.json["error"]["code"] == "unsupported_delivery_model"
    assert (
        client.get(f"{BASE}/incidents/{med['id']}").json["data"]["notifications"][0][
            "attempt_count"
        ]
        == 1
    )

    # Retry rejects stale version and missing security headers cleanly.
    assert (
        _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": 99},
            key="stale-retry-key",
        ).status_code
        == 409
    )
    no_key_hdrs = headers(session["csrf_token"])
    no_key_hdrs.pop("Idempotency-Key")
    assert (
        client.post(
            f"{BASE}/incidents/{med['id']}/notifications/{nid}/retry",
            json={"expected_version": 2},
            headers=no_key_hdrs,
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"{BASE}/incidents/{med['id']}/notifications/{nid}/retry",
            json={"expected_version": 2},
            headers=headers(session["csrf_token"], origin="https://evil.invalid"),
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"{BASE}/incidents/{med['id']}/notifications/{nid}/retry?extra=1",
            json={"expected_version": 2},
            headers=headers(session["csrf_token"]),
        ).status_code
        == 400
    )

    # Injected OperationalError rolls back retry attempt cleanly.
    orig_append = incidents_api.append_event

    def fail_attempt_early(*args, **kwargs):
        if args[3] == "notification_delivery_attempted":
            raise psycopg.OperationalError("injected retry event failure")
        return orig_append(*args, **kwargs)

    with monkeypatch.context() as mp:
        mp.setattr(incidents_api, "append_event", fail_attempt_early)
        rb_retry = _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": 2},
            key="rb-retry",
        )
    assert rb_retry.status_code == 503
    assert client.get(f"{BASE}/incidents/{med['id']}").json["data"]["version"] == 2

    # 2. Attempt limit (max 5 total attempts), idempotent replay, conflict, stale version & cancel survival
    ver = 2
    for expected_att in (2, 3, 4, 5):
        r = _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": ver},
            key=f"retry-{expected_att}",
        )
        assert r.status_code == 200, r.json
        assert r.json["data"]["attempt_count"] == expected_att
        # Duplicate replay does not advance attempts or version
        dup = _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": ver},
            key=f"retry-{expected_att}",
        )
        assert dup.status_code == 200
        assert dup.json["data"] == r.json["data"]
        ver = r.json["data"]["incident_version"]

    # Same key different body -> 409 conflict; 6th attempt -> 409 attempt_limit_reached
    assert (
        _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": ver},
            key="retry-5",
        ).status_code
        == 409
    )
    exhausted = _post(
        client,
        session,
        f"/incidents/{med['id']}/notifications/{nid}/retry",
        {"expected_version": ver},
    )
    assert exhausted.status_code == 409
    assert exhausted.json["error"]["code"] == "attempt_limit_reached"

    # Cancellation recovers cleanly after attempt exhaustion
    cancelled = _post(
        client,
        session,
        f"/incidents/{med['id']}/transition",
        {"expected_version": ver, "target": "cancelled"},
    )
    assert cancelled.status_code == 200
    # Terminal incident rejects retry
    assert (
        _post(
            client,
            session,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": cancelled.json["data"]["version"]},
        ).status_code
        == 409
    )

    # 3. Rollback on injected failure, event quota exhaustion, and cross-session / auth guards
    assert _patch(client, session, "link-26", False, 2).status_code == 200
    assert _patch(client, session, "link-33", False, 3).status_code == 200
    other_c, other_s = start(seed=10)
    assert other_c.get(f"{BASE}/analytics").json["data"]["incidents"]["total"] == 0
    assert (
        _post(
            other_c,
            other_s,
            f"/incidents/{med['id']}/notifications/{nid}/retry",
            {"expected_version": 1},
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"{BASE}/incidents/{med['id']}/notifications/{nid}/retry",
            json={"expected_version": 1},
            headers=headers("bad-csrf"),
        ).status_code
        == 403
    )

    sec = _report_scenario(client, session, "security")
    police_nid = _notif(sec, "police")["id"]
    # Pending notification is not retryable
    assert (
        _post(
            client,
            session,
            f"/incidents/{sec['id']}/notifications/{police_nid}/retry",
            {"expected_version": 1},
        ).status_code
        == 409
    )

    orig_append = incidents_api.append_event

    def fail_attempt_event(*args, **kwargs):
        if args[3] == "notification_delivery_attempted":
            raise psycopg.OperationalError("injected delivery event failure")
        return orig_append(*args, **kwargs)

    with monkeypatch.context() as mp:
        mp.setattr(incidents_api, "append_event", fail_attempt_event)
        rb = _post(
            client,
            session,
            f"/incidents/{sec['id']}/dispatch",
            {"expected_version": 1},
            key="rb-dispatch",
        )
    assert rb.status_code == 503
    assert client.get(f"{BASE}/incidents/{sec['id']}").json["data"]["version"] == 1

    # Complete security incident up to responding and verify analytics filters, unsupported/rollback ack & read-only behavior
    d_sec = _post(
        client,
        session,
        f"/incidents/{sec['id']}/dispatch",
        {"expected_version": 1},
        key="rb-dispatch",
    ).json["data"]
    s_ver = d_sec["version"]
    # Retrying an already delivered notification returns 409 notification_not_retryable.
    deliv_retry = _post(
        client,
        session,
        f"/incidents/{sec['id']}/notifications/{police_nid}/retry",
        {"expected_version": s_ver},
    )
    assert deliv_retry.status_code == 409
    assert deliv_retry.json["error"]["code"] == "notification_not_retryable"
    with monkeypatch.context() as mp:
        mp.setattr(incidents_api, "trace_packet", mock_unsupported)
        assert (
            _post(
                client,
                session,
                f"/incidents/{sec['id']}/notifications/{police_nid}/ack",
                {"expected_version": s_ver},
            ).status_code
            == 422
        )

    def fail_ack_event(*args, **kwargs):
        if args[3] == "notification_acknowledged":
            raise psycopg.OperationalError("injected ack event failure")
        return orig_append(*args, **kwargs)

    with monkeypatch.context() as mp:
        mp.setattr(incidents_api, "append_event", fail_ack_event)
        assert (
            _post(
                client,
                session,
                f"/incidents/{sec['id']}/notifications/{police_nid}/ack",
                {"expected_version": s_ver},
                key="rb-ack",
            ).status_code
            == 503
        )
    assert client.get(f"{BASE}/incidents/{sec['id']}").json["data"]["version"] == s_ver
    for n in sorted(sec["notifications"], key=lambda x: x["department_id"]):
        s_ver = _post(
            client,
            session,
            f"/incidents/{sec['id']}/notifications/{n['id']}/ack",
            {"expected_version": s_ver},
        ).json["data"]["incident_version"]
    s_ver = _post(
        client,
        session,
        f"/incidents/{sec['id']}/dispatch",
        {"expected_version": s_ver},
    ).json["data"]["version"]
    _step(client, session, client.get(f"{BASE}/session").json["data"]["version"], 12)
    s_ver = _post(
        client,
        session,
        f"/incidents/{sec['id']}/transition",
        {"expected_version": s_ver, "target": "responding"},
    ).json["data"]["version"]
    # Cancelling after responding keeps responded_sim_s included in response_time
    _post(
        client,
        session,
        f"/incidents/{sec['id']}/transition",
        {"expected_version": s_ver, "target": "cancelled"},
    )

    now = datetime.now(UTC)
    from_str = (now - timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    to_str = (now + timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    filtered = client.get(
        f"{BASE}/analytics?type=security&status=cancelled&from={from_str}&to={to_str}"
    )
    assert filtered.status_code == 200, filtered.json
    f_data = filtered.json["data"]
    assert f_data["incidents"]["total"] == 1
    assert f_data["response_time"]["average_sim_s"] == 12.0
    assert f_data["delivery_attempts"]["succeeded"] == 2
    assert f_data["delivery_attempts"]["denominator"] == 2

    # Overall analytics on session includes both cancelled incidents (1 unresponded, 1 responded)
    snap_before = owner.execute(
        "SELECT version,ordinary_commands,writes,event_seq,sim_time_s,topology_revision FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone()
    overall = client.get(f"{BASE}/analytics").json["data"]
    assert overall["incidents"]["total"] == 3
    assert overall["incidents"]["cancelled_count"] == 2
    assert overall["incidents"]["by_status"]["classified"] == 1
    assert overall["response_time"]["included_count"] == 1
    assert overall["response_time"]["excluded_unresponded_count"] == 2
    assert overall["response_time"]["average_sim_s"] == 12.0
    snap_after = owner.execute(
        "SELECT version,ordinary_commands,writes,event_seq,sim_time_s,topology_revision FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone()
    assert snap_after == snap_before

    # Empty cohort returns null rates/averages and 0 counts; unauthenticated returns 401.
    empty = client.get(f"{BASE}/analytics?from={to_str}").json["data"]
    assert empty["incidents"]["total"] == 0
    assert empty["response_time"]["average_sim_s"] is None
    assert empty["delivery_attempts"]["success_rate"] is None
    assert empty["delivery_attempts"]["failure_rate"] is None
    assert client.application.test_client().get(f"{BASE}/analytics").status_code == 401

    for bad_q in (
        "analytics?unknown=1",
        "analytics?type=medical&type=fire",
        "analytics?type=invalid",
        "analytics?status=bogus",
        "analytics?from=2026-12-15",
        "analytics?from=2026-12-15T00:00:00",
        "analytics?from=2026-12-15T10:00:00%2B05:00",
        f"analytics?from={to_str}&to={from_str}",
    ):
        assert client.get(f"{BASE}/{bad_q}").status_code == 400

    # 4. Concurrent PATCH + dispatch and concurrent reset + retry races
    fire2 = _report_scenario(client, session, "medical_small")
    cookie = client.get_cookie("rescuenet", path=BASE).value
    b1 = Barrier(2)

    def run_patch():
        c = app.test_client()
        c.set_cookie("rescuenet", cookie, path=BASE)
        b1.wait(timeout=10)
        return _patch(c, session, "link-26", True, 4)

    def run_dispatch():
        c = app.test_client()
        c.set_cookie("rescuenet", cookie, path=BASE)
        b1.wait(timeout=10)
        return _post(
            c, session, f"/incidents/{fire2['id']}/dispatch", {"expected_version": 1}
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        p_r = pool.submit(run_patch)
        d_r = pool.submit(run_dispatch)
        assert p_r.result().status_code == 200
        d_res = d_r.result()
        assert d_res.status_code == 200
        att = d_res.json["data"]["delivery_attempts"][0]
        assert (att["topology_revision"], att["route_cost"]) in ((4, 1), (5, 101))

    # Concurrent reset + retry serialization
    assert _patch(client, session, "link-33", True, 5).status_code == 200
    med_race = _report_scenario(client, session, "medical_small")
    med_nid = med_race["notifications"][0]["id"]
    _post(
        client,
        session,
        f"/incidents/{med_race['id']}/dispatch",
        {"expected_version": 1},
    )
    sess_v = client.get(f"{BASE}/session").json["data"]["version"]
    b2 = Barrier(2)

    def run_retry():
        c = app.test_client()
        c.set_cookie("rescuenet", cookie, path=BASE)
        b2.wait(timeout=10)
        return _post(
            c,
            session,
            f"/incidents/{med_race['id']}/notifications/{med_nid}/retry",
            {"expected_version": 2},
        )

    def run_reset():
        c = app.test_client()
        c.set_cookie("rescuenet", cookie, path=BASE)
        b2.wait(timeout=10)
        return _post(c, session, "/session/reset", {"expected_version": sess_v})

    with ThreadPoolExecutor(max_workers=2) as pool:
        rf = pool.submit(run_retry)
        zf = pool.submit(run_reset)
        assert rf.result().status_code in (200, 404, 409)
        assert zf.result().status_code in (200, 409)

    # Ensure clean reset then verify event-quota exhaustion rollback on multi-notification dispatch
    cur_v = client.get(f"{BASE}/session").json["data"]["version"]
    assert (
        _post(
            client, session, "/session/reset", {"expected_version": cur_v}
        ).status_code
        == 200
    )
    fire_q = _report_scenario(client, session, "fire_multi")
    current_ord = owner.execute(
        "SELECT count(*) FROM events WHERE session_id=%s AND event_type NOT IN ('incident_resolved','incident_cancelled','allocation_released')",
        (session["id"],),
    ).fetchone()[0]
    last_seq = owner.execute(
        "SELECT event_seq FROM demo_sessions WHERE id=%s", (session["id"],)
    ).fetchone()[0]
    need = 998 - current_ord
    owner.execute(
        """INSERT INTO events(session_id,event_seq,event_type,payload,simulated_s)
           SELECT %s,n,'simulation_advanced','{}',0 FROM generate_series(%s::bigint,%s::bigint) n""",
        (session["id"], last_seq + 1, last_seq + need),
    )
    owner.execute(
        "UPDATE demo_sessions SET event_seq=%s WHERE id=%s",
        (last_seq + need, session["id"]),
    )
    # Dispatch requires 1 (incident_dispatching) + 3 (attempts) = 4 events > remaining 2
    quota_fail = _post(
        client,
        session,
        f"/incidents/{fire_q['id']}/dispatch",
        {"expected_version": 1},
    )
    assert quota_fail.status_code == 429
    q_detail = client.get(f"{BASE}/incidents/{fire_q['id']}").json["data"]
    assert q_detail["status"] == "classified"
    assert all(
        n["status"] == "pending" and n["attempt_count"] == 0
        for n in q_detail["notifications"]
    )


def test_deterministic_seeded_dispatch_repeatability(start):
    def run_sequence():
        c, s = start(seed=2026)
        inc = _post(c, s, "/incidents", generate(0, 0, "fire_multi")[1]).json["data"]
        _patch(c, s, "link-26", True, 0)
        d1 = _post(
            c, s, f"/incidents/{inc['id']}/dispatch", {"expected_version": 1}
        ).json["data"]
        ver = d1["version"]
        for n in sorted(inc["notifications"], key=lambda x: x["department_id"]):
            ver = _post(
                c,
                s,
                f"/incidents/{inc['id']}/notifications/{n['id']}/ack",
                {"expected_version": ver},
            ).json["data"]["incident_version"]
        d2 = _post(
            c, s, f"/incidents/{inc['id']}/dispatch", {"expected_version": ver}
        ).json["data"]
        events = c.get(f"{BASE}/events").json["data"]["items"]
        return (
            [
                (
                    a["department_id"],
                    a["status"],
                    a["path_trace"]["logical_path"],
                    a["path_trace"]["route_cost"],
                )
                for a in d1["delivery_attempts"]
            ],
            [(r["department_id"], r["newly_allocated_units"]) for r in d2["resources"]],
            [e["event_type"] for e in events],
        )

    assert run_sequence() == run_sequence()


def test_analytics_rfc3339_utc_validation_matches_openapi(start):
    import json
    from pathlib import Path

    from jsonschema import Draft202012Validator

    client, _ = start(seed=99)
    contract = json.loads((Path(__file__).parents[1] / "openapi.json").read_text())
    analytics_params = {
        p["name"]: p["schema"]
        for p in contract["paths"]["/analytics"]["get"]["parameters"]
    }
    validator = Draft202012Validator(analytics_params["from"])

    valid_timestamps = (
        ("2026-12-15T10:00:00Z", "2026-12-15T10:00:00Z"),
        ("2026-12-15T10:00:00.123456Z", "2026-12-15T10:00:00.123456Z"),
        ("2026-12-15T10:00:00+00:00", "2026-12-15T10:00:00%2B00:00"),
    )
    for raw_value, encoded in valid_timestamps:
        assert validator.is_valid(raw_value)
        r = client.get(f"{BASE}/analytics?from={encoded}&to={encoded}")
        assert r.status_code == 200
        assert r.json["data"]["incidents"]["total"] == 0

    invalid_cases = (
        ("2026-12-15 10:00:00Z", "2026-12-15%2010:00:00Z", False),
        ("2026-12-15t10:00:00Z", "2026-12-15t10:00:00Z", False),
        ("2026-12-15T10:00:00z", "2026-12-15T10:00:00z", False),
        ("20261215T100000Z", "20261215T100000Z", False),
        ("2026-12-15T10:00Z", "2026-12-15T10:00Z", False),
        ("2026-12-15T10:00:00.1234567Z", "2026-12-15T10:00:00.1234567Z", False),
        ("2026-12-15T10:00:00-00:00", "2026-12-15T10:00:00-00:00", False),
        ("2026-12-15T10:00:00+00", "2026-12-15T10:00:00%2B00", False),
        ("2026-12-15T10:00:00+05:00", "2026-12-15T10:00:00%2B05:00", False),
        # Regex accepts 2026-02-30 calendar string shape; datetime.fromisoformat rejects it.
        ("2026-02-30T00:00:00Z", "2026-02-30T00:00:00Z", True),
    )
    for raw_value, encoded, regex_valid in invalid_cases:
        assert validator.is_valid(raw_value) is regex_valid
        r = client.get(f"{BASE}/analytics?from={encoded}")
        assert r.status_code == 400
        assert r.json["error"]["code"] == "invalid_query"
        assert client.get(f"{BASE}/analytics?to={encoded}").status_code == 400
