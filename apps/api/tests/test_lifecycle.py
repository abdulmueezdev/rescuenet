from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import psycopg
from conftest import BASE, headers

from rescuenet.domain import generate

FIRE = generate(0, 0, "fire_multi")[1]


def post(client, session, path, body, key=None):
    return client.post(
        BASE + path,
        json=body,
        headers=headers(session["csrf_token"], key),
    )


def report(client, session, key=None):
    result = post(client, session, "/incidents", FIRE, key)
    assert result.status_code == 201, result.json
    return result.json["data"]


def delivered(owner, incident, department="fire"):
    owner.execute(
        "UPDATE notifications SET status='delivered' WHERE incident_id=%s AND department_id=%s",
        (incident["id"], department),
    )
    return owner.execute(
        "SELECT id FROM notifications WHERE incident_id=%s AND department_id=%s",
        (incident["id"], department),
    ).fetchone()[0]


def acknowledge(client, session, incident, notification, version, key=None):
    return post(
        client,
        session,
        f"/incidents/{incident}/notifications/{notification}/ack",
        {"expected_version": version},
        key,
    )


def test_pending_dispatch_and_full_lifecycle(start, owner):
    client, session = start()
    incident = report(client, session)
    notifications = incident["notifications"]
    direct_classification = post(
        client,
        session,
        f"/incidents/{incident['id']}/transition",
        {"expected_version": 1, "target": "classified"},
    )
    assert direct_classification.status_code == 409
    direct_dispatch_state = post(
        client,
        session,
        f"/incidents/{incident['id']}/transition",
        {"expected_version": 1, "target": "dispatching"},
    )
    assert direct_dispatch_state.status_code == 409
    pending_ack = acknowledge(
        client, session, incident["id"], notifications[0]["id"], 1
    )
    assert pending_ack.status_code == 409

    first_dispatch = post(
        client,
        session,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": 1},
        "dispatch-notify",
    )
    assert first_dispatch.status_code == 200
    assert all(
        item["newly_allocated_units"] == 0
        for item in first_dispatch.json["data"]["resources"]
    )
    version = first_dispatch.json["data"]["version"]
    for row in notifications:
        response = acknowledge(client, session, incident["id"], row["id"], version)
        assert response.status_code == 200, response.json
        version += 1

    stale = post(
        client,
        session,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": 1},
    )
    assert stale.status_code == 409
    result = post(
        client,
        session,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": version},
        "dispatch-all",
    )
    assert result.status_code == 200, result.json
    dispatched = result.json["data"]
    assert dispatched["status"] == "dispatching"
    assert all(x["outstanding_units"] == 0 for x in dispatched["resources"])
    assert {
        (x["department_id"], x["resource_kind"]): x["newly_allocated_units"]
        for x in dispatched["resources"]
    } == {
        ("fire", "fire_engine"): 2,
        ("rescue", "rescue_team"): 1,
        ("hospital", "ambulance"): 1,
    }
    version += 1
    responding = post(
        client,
        session,
        f"/incidents/{incident['id']}/transition",
        {"expected_version": version, "target": "responding"},
    )
    assert responding.status_code == 200, responding.json
    assert responding.json["data"]["status"] == "responding"
    version += 1
    session_version = client.get(BASE + "/session").json["data"]["version"]
    stale_step = post(
        client,
        session,
        "/simulation/step",
        {"expected_version": session_version - 1, "seconds": 1},
    )
    assert stale_step.status_code == 409
    for seconds in (0, 61, True, 1.0):
        invalid_step = post(
            client,
            session,
            "/simulation/step",
            {"expected_version": session_version, "seconds": seconds},
        )
        assert invalid_step.status_code == 422
    step = post(
        client,
        session,
        "/simulation/step",
        {"expected_version": session_version, "seconds": 60},
    )
    assert step.status_code == 200 and step.json["data"]["sim_time_s"] == 60
    resolved = post(
        client,
        session,
        f"/incidents/{incident['id']}/transition",
        {"expected_version": version, "target": "resolved"},
    )
    assert resolved.status_code == 200, resolved.json
    assert resolved.json["data"]["resolved_sim_s"] == 60
    assert {a["status"] for a in resolved.json["data"]["allocations"]} == {"released"}
    assert {d["available"] for d in client.get(BASE + "/departments").json["data"]} == {
        3,
        4,
    }
    assert (
        post(
            client,
            session,
            f"/incidents/{incident['id']}/transition",
            {"expected_version": version + 1, "target": "cancelled"},
        ).status_code
        == 409
    )
    page = client.get(BASE + "/incidents?status=resolved").json["data"]
    assert [item["id"] for item in page["items"]] == [incident["id"]]
    event_types = [
        e["event_type"] for e in client.get(BASE + "/events").json["data"]["items"]
    ]
    assert (
        "allocation_released" in event_types and event_types[-1] == "incident_resolved"
    )


def test_lifecycle_commands_enforce_csrf_and_origin(start):
    client, session = start()
    incident = report(client, session)
    path = f"/incidents/{incident['id']}/dispatch"
    body = {"expected_version": 1}
    assert (
        client.post(BASE + path, json=body, headers=headers("invalid-csrf")).status_code
        == 403
    )
    assert (
        client.post(
            BASE + path,
            json=body,
            headers=headers(session["csrf_token"], origin="https://evil.invalid"),
        ).status_code
        == 403
    )
    assert (
        client.get(BASE + f"/incidents/{incident['id']}").json["data"]["status"]
        == "classified"
    )
    assert client.get(BASE + "/session").json["data"]["version"] == 1


def test_partial_competing_allocations_and_shortage(app, start, owner):
    client, session = start()
    owner.execute(
        "UPDATE resource_pools SET capacity=3 WHERE session_id=%s AND resource_kind='fire_engine'",
        (session["id"],),
    )
    incidents = [report(client, session, f"report-{i}") for i in range(2)]
    for row in incidents:
        notification = delivered(owner, row)
        ack = acknowledge(client, session, row["id"], notification, 1)
        assert ack.status_code == 200

    barrier = Barrier(2)

    def dispatch_one(row):
        duplicate = app.test_client()
        duplicate.set_cookie(
            "rescuenet", client.get_cookie("rescuenet", path=BASE).value, path=BASE
        )
        barrier.wait(timeout=10)
        return post(
            duplicate,
            session,
            f"/incidents/{row['id']}/dispatch",
            {"expected_version": 2},
            f"dispatch-{row['id']}",
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(dispatch_one, incidents))
    assert [r.status_code for r in results] == [200, 200]
    active = owner.execute(
        "SELECT sum(units) FROM allocations WHERE session_id=%s AND department_id='fire' AND status='active'",
        (session["id"],),
    ).fetchone()[0]
    assert active == 3
    rows = [
        next(
            x
            for x in result.json["data"]["resources"]
            if x["resource_kind"] == "fire_engine"
        )
        for result in results
    ]
    assert sum(x["newly_allocated_units"] for x in rows) == 3
    shortage = next(x for x in rows if x["outstanding_units"])
    assert shortage["outstanding_units"] == 1
    assert shortage["shortage_reason"] == "insufficient_capacity"
    assert (
        owner.execute(
            "SELECT count(*) FROM allocations WHERE session_id=%s AND department_id<>'fire' AND status='active'",
            (session["id"],),
        ).fetchone()[0]
        == 0
    )
    department = next(
        d for d in client.get(BASE + "/departments").json["data"] if d["id"] == "fire"
    )
    assert department["available"] == 0
    assert all(
        0 <= row["available"] <= row["capacity"]
        for row in client.get(BASE + "/departments").json["data"]
    )


def test_dispatch_retries_release_once_and_recover_capacity(start, owner):
    client, session = start()
    owner.execute(
        "UPDATE resource_pools SET capacity=3 WHERE session_id=%s AND resource_kind='fire_engine'",
        (session["id"],),
    )
    first, second = report(client, session, "first"), report(client, session, "second")
    first_fire, second_fire = delivered(owner, first), delivered(owner, second)
    first_hospital = delivered(owner, first, "hospital")
    assert acknowledge(client, session, first["id"], first_fire, 1).status_code == 200
    assert acknowledge(client, session, second["id"], second_fire, 1).status_code == 200
    one = post(
        client, session, f"/incidents/{first['id']}/dispatch", {"expected_version": 2}
    )
    two = post(
        client, session, f"/incidents/{second['id']}/dispatch", {"expected_version": 2}
    )
    first_fire_units = next(
        x["newly_allocated_units"]
        for x in one.json["data"]["resources"]
        if x["resource_kind"] == "fire_engine"
    )
    assert first_fire_units == 2
    fire_two = next(
        x for x in two.json["data"]["resources"] if x["resource_kind"] == "fire_engine"
    )
    assert fire_two["outstanding_units"] == 1

    # Release the first incident's active units, then retry the second's outstanding demand.
    cancel_first = post(
        client,
        session,
        f"/incidents/{first['id']}/transition",
        {"expected_version": 3, "target": "cancelled"},
    )
    assert cancel_first.status_code == 200
    assert (
        acknowledge(client, session, first["id"], first_hospital, 4).status_code == 409
    )
    assert (
        post(
            client,
            session,
            f"/incidents/{first['id']}/dispatch",
            {"expected_version": 4},
        ).status_code
        == 409
    )
    retry = post(
        client,
        session,
        f"/incidents/{second['id']}/dispatch",
        {"expected_version": 3},
        "retry-second",
    )
    assert retry.status_code == 200
    fire = next(
        x
        for x in retry.json["data"]["resources"]
        if x["resource_kind"] == "fire_engine"
    )
    assert fire["previously_allocated_units"] + fire["newly_allocated_units"] == 2
    assert fire["outstanding_units"] == 0
    released = owner.execute(
        "SELECT count(*) FROM allocations WHERE incident_id=%s AND status='released'",
        (first["id"],),
    ).fetchone()[0]
    assert released == 1
    duplicate_terminal = post(
        client,
        session,
        f"/incidents/{first['id']}/transition",
        {"expected_version": 4, "target": "cancelled"},
    )
    assert duplicate_terminal.status_code == 409
    assert (
        owner.execute(
            "SELECT count(*) FROM allocations WHERE incident_id=%s AND status='released'",
            (first["id"],),
        ).fetchone()[0]
        == 1
    )


def test_concurrent_duplicate_dispatch(app, start, owner):
    client, session = start()
    incident = report(client, session)
    fire = delivered(owner, incident)
    assert acknowledge(client, session, incident["id"], fire, 1).status_code == 200
    cookie = client.get_cookie("rescuenet", path=BASE)
    barrier = Barrier(6)

    def send(_):
        duplicate = app.test_client()
        duplicate.set_cookie("rescuenet", cookie.value, path=BASE)
        barrier.wait(timeout=10)
        return post(
            duplicate,
            session,
            f"/incidents/{incident['id']}/dispatch",
            {"expected_version": 2},
            "same-dispatch",
        )

    with ThreadPoolExecutor(max_workers=6) as executor:
        results = list(executor.map(send, range(6)))
    assert all(r.status_code == 200 for r in results)
    assert all(r.json["data"] == results[0].json["data"] for r in results)
    assert (
        owner.execute(
            "SELECT count(*) FROM allocations WHERE incident_id=%s AND status='active'",
            (incident["id"],),
        ).fetchone()[0]
        == 1
    )


def test_canonical_long_ack_routes_and_targeted_receipts(start, owner):
    client, session = start()
    incident = report(client, session, "report-one")
    second = report(client, session, "report-two")
    fire_id = delivered(owner, incident, "fire")
    hospital_id = delivered(owner, incident, "hospital")
    second_id = delivered(owner, second, "hospital")
    path = f"/incidents/{incident['id']}/notifications/{fire_id}/ack"
    assert len(BASE + path) > 80
    first = acknowledge(client, session, incident["id"], fire_id, 1, "same-target")
    assert first.status_code == 200
    upper = (
        f"/incidents/{incident['id'].upper()}/notifications/{str(fire_id).upper()}/ack"
    )
    replay = post(client, session, upper, {"expected_version": 1}, "same-target")
    assert replay.status_code == 200
    other_notification = acknowledge(
        client, session, incident["id"], hospital_id, 2, "same-target"
    )
    other_incident = acknowledge(
        client, session, second["id"], second_id, 1, "same-target"
    )
    assert other_notification.status_code == other_incident.status_code == 200
    conflict = acknowledge(client, session, incident["id"], fire_id, 2, "same-target")
    assert conflict.status_code == 409
    routes = owner.execute(
        "SELECT route FROM idempotency_keys WHERE session_id=%s AND key='same-target' ORDER BY route",
        (session["id"],),
    ).fetchall()
    assert len(routes) == 3 and all(len(route[0]) > 80 for route in routes)


def test_reset_tombstones_receipts_keeps_counters_and_clears_allocations(start, owner):
    client, session = start()
    incident = report(client, session, "report-old")
    fire = delivered(owner, incident)
    assert (
        acknowledge(client, session, incident["id"], fire, 1, "ack-old").status_code
        == 200
    )
    dispatched = post(
        client,
        session,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": 2},
        "dispatch-old",
    )
    assert dispatched.status_code == 200
    terminal = report(client, session, "report-terminal")
    cancelled = post(
        client,
        session,
        f"/incidents/{terminal['id']}/transition",
        {"expected_version": 1, "target": "cancelled"},
        "cancel-old",
    )
    assert cancelled.status_code == 200
    owner.execute(
        "UPDATE demo_sessions SET topology_revision=17 WHERE id=%s", (session["id"],)
    )
    before = client.get(BASE + "/session").json["data"]
    reset = post(
        client,
        session,
        "/session/reset",
        {"expected_version": before["version"]},
        "reset-new",
    )
    assert reset.status_code == 200, reset.json
    after = reset.json["data"]
    assert after["version"] == before["version"] + 1
    assert after["topology_revision"] == 18
    assert after["limits"]["recovery_events"] == 500
    assert client.get(BASE + "/events").json["data"]["items"] == []
    assert (
        owner.execute(
            "SELECT event_seq FROM demo_sessions WHERE id=%s", (session["id"],)
        ).fetchone()[0]
        > 0
    )
    assert (
        owner.execute(
            "SELECT count(*) FROM allocations WHERE session_id=%s AND status='active'",
            (session["id"],),
        ).fetchone()[0]
        == 0
    )
    for path, body, key in (
        ("/incidents", FIRE, "report-old"),
        (
            f"/incidents/{incident['id']}/notifications/{fire}/ack",
            {"expected_version": 1},
            "ack-old",
        ),
        (
            f"/incidents/{incident['id']}/dispatch",
            {"expected_version": 2},
            "dispatch-old",
        ),
        (
            f"/incidents/{terminal['id']}/transition",
            {"expected_version": 1, "target": "cancelled"},
            "cancel-old",
        ),
    ):
        assert post(client, session, path, body, key).status_code == 409
    assert client.get(BASE + f"/incidents/{incident['id']}").status_code == 404


def test_cross_session_incident_and_notification_access(start, owner):
    a, sa = start()
    b, sb = start()
    incident = report(a, sa)
    fire = delivered(owner, incident)
    assert acknowledge(a, sa, incident["id"], fire, 1).status_code == 200
    allocated = post(
        a,
        sa,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": 2},
    )
    assert allocated.status_code == 200
    notification = incident["notifications"][0]["id"]
    assert (
        post(
            b, sb, f"/incidents/{incident['id']}/dispatch", {"expected_version": 1}
        ).status_code
        == 404
    )
    assert acknowledge(b, sb, incident["id"], notification, 1).status_code == 404
    assert b.get(BASE + f"/incidents/{incident['id']}").status_code == 404
    assert (
        owner.execute(
            "SELECT sum(units) FROM allocations WHERE session_id=%s AND status='active'",
            (sa["id"],),
        ).fetchone()[0]
        == 2
    )
    assert (
        owner.execute(
            "SELECT count(*) FROM allocations WHERE session_id=%s", (sb["id"],)
        ).fetchone()[0]
        == 0
    )


def test_concurrent_reset_serializes_with_dispatch(app, start, owner):
    client, session = start()
    incident = report(client, session)
    fire = delivered(owner, incident)
    assert acknowledge(client, session, incident["id"], fire, 1).status_code == 200
    cookie = client.get_cookie("rescuenet", path=BASE)
    before = client.get(BASE + "/session").json["data"]
    barrier = Barrier(2)

    def run(path, body, key):
        duplicate = app.test_client()
        duplicate.set_cookie("rescuenet", cookie.value, path=BASE)
        barrier.wait(timeout=10)
        return post(duplicate, session, path, body, key)

    with ThreadPoolExecutor(max_workers=2) as executor:
        dispatch_future = executor.submit(
            run,
            f"/incidents/{incident['id']}/dispatch",
            {"expected_version": 2},
            "race-dispatch",
        )
        reset_future = executor.submit(
            run,
            "/session/reset",
            {"expected_version": before["version"]},
            "race-reset",
        )
        dispatch_result, reset_result = dispatch_future.result(), reset_future.result()
    assert dispatch_result.status_code in (200, 404, 409)
    assert reset_result.status_code in (200, 409)
    current = client.get(BASE + "/session").json["data"]
    final = post(
        client,
        session,
        "/session/reset",
        {"expected_version": current["version"]},
        "race-reset-final",
    )
    assert final.status_code == 200
    assert client.get(BASE + f"/incidents/{incident['id']}").status_code == 404
    stale_dispatch = post(
        client,
        session,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": 2},
        "race-dispatch",
    )
    assert stale_dispatch.status_code in (404, 409)
    assert (
        owner.execute(
            "SELECT count(*) FROM allocations WHERE session_id=%s AND status='active'",
            (session["id"],),
        ).fetchone()[0]
        == 0
    )


def test_recovery_lane_survives_command_and_event_quotas(start, owner):
    client, session = start()
    incident = report(client, session)
    owner.execute(
        "UPDATE incidents SET status='responding' WHERE id=%s", (incident["id"],)
    )
    owner.execute(
        """INSERT INTO allocations(session_id,incident_id,department_id,resource_kind,units,status)
           VALUES(%s,%s,'fire','fire_engine',1,'active')""",
        (session["id"], incident["id"]),
    )
    owner.execute(
        """INSERT INTO events(session_id,event_seq,event_type,payload,simulated_s)
           SELECT %s,n,'simulation_advanced','{}',0 FROM generate_series(3,1000) n""",
        (session["id"],),
    )
    owner.execute(
        "UPDATE demo_sessions SET ordinary_commands=500,writes=120,window_start=now(),event_seq=1000 WHERE id=%s",
        (session["id"],),
    )
    assert (
        post(
            client, session, "/simulation/step", {"expected_version": 1, "seconds": 1}
        ).status_code
        == 429
    )
    cancel = post(
        client,
        session,
        f"/incidents/{incident['id']}/transition",
        {"expected_version": 1, "target": "cancelled"},
        "recover-cancel",
    )
    assert cancel.status_code == 200, cancel.json
    assert (
        owner.execute(
            "SELECT count(*) FROM allocations WHERE incident_id=%s AND status='active'",
            (incident["id"],),
        ).fetchone()[0]
        == 0
    )
    assert (
        owner.execute(
            "SELECT count(*) FROM events WHERE session_id=%s AND event_type IN ('incident_cancelled','allocation_released')",
            (session["id"],),
        ).fetchone()[0]
        == 2
    )
    current = client.get(BASE + "/session").json["data"]
    reset = post(
        client,
        session,
        "/session/reset",
        {"expected_version": current["version"]},
        "quota-reset",
    )
    assert reset.status_code == 200, reset.json
    current = client.get(BASE + "/session").json["data"]
    assert (
        post(
            client,
            session,
            "/session/reset",
            {"expected_version": current["version"]},
            "quota-reset-2",
        ).status_code
        == 200
    )
    assert owner.execute(
        "SELECT ordinary_commands,event_seq FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone() == (500, 1002)


def test_reset_rate_and_lifetime_limits_are_bounded(start, owner):
    client, session = start()
    owner.execute(
        "UPDATE demo_sessions SET reset_count=20 WHERE id=%s", (session["id"],)
    )
    assert (
        post(
            client,
            session,
            "/session/reset",
            {"expected_version": 0},
        ).status_code
        == 429
    )


def test_transaction_rolls_back_allocation_release_and_step(start, owner, monkeypatch):
    client, session = start()
    incident = report(client, session)
    fire = delivered(owner, incident)
    assert acknowledge(client, session, incident["id"], fire, 1).status_code == 200
    from rescuenet import incidents as api

    original = api.append_event

    def fail_allocation(conn, sess, incident_id, kind, payload, simulated_s=None):
        if kind == "allocation_created":
            raise psycopg.OperationalError("injected allocation event failure")
        return original(conn, sess, incident_id, kind, payload, simulated_s)

    with monkeypatch.context() as patch:
        patch.setattr(api, "append_event", fail_allocation)
        failed = post(
            client,
            session,
            f"/incidents/{incident['id']}/dispatch",
            {"expected_version": 2},
            "rollback-dispatch",
        )
    assert failed.status_code == 503
    detail = client.get(BASE + f"/incidents/{incident['id']}").json["data"]
    assert detail["status"] == "classified" and detail["version"] == 2
    assert detail["allocations"] == []
    assert {
        n["department_id"]: (n["status"], n["attempt_count"])
        for n in detail["notifications"]
    } == {
        "fire": ("acknowledged", 0),
        "hospital": ("pending", 0),
        "rescue": ("pending", 0),
    }
    dispatched = post(
        client,
        session,
        f"/incidents/{incident['id']}/dispatch",
        {"expected_version": 2},
    )
    assert dispatched.status_code == 200

    version = dispatched.json["data"]["version"]

    def fail_release(conn, sess, incident_id, kind, payload, simulated_s=None):
        if kind == "allocation_released":
            raise psycopg.OperationalError("injected release event failure")
        return original(conn, sess, incident_id, kind, payload, simulated_s)

    with monkeypatch.context() as patch:
        patch.setattr(api, "append_event", fail_release)
        failed = post(
            client,
            session,
            f"/incidents/{incident['id']}/transition",
            {"expected_version": version, "target": "cancelled"},
            "rollback-release",
        )
    assert failed.status_code == 503
    detail = client.get(BASE + f"/incidents/{incident['id']}").json["data"]
    assert detail["status"] == "dispatching" and any(
        a["status"] == "active" for a in detail["allocations"]
    )

    session_version = client.get(BASE + "/session").json["data"]["version"]
    with monkeypatch.context() as patch:
        patch.setattr(
            api,
            "append_event",
            lambda *args, **kwargs: (_ for _ in ()).throw(
                psycopg.OperationalError("injected step event failure")
            ),
        )
        failed = post(
            client,
            session,
            "/simulation/step",
            {"expected_version": session_version, "seconds": 10},
        )
    assert failed.status_code == 503
    assert client.get(BASE + "/session").json["data"]["sim_time_s"] == 0
