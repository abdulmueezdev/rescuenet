from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Event

import psycopg
from conftest import BASE, headers


def _patch(client, session, link_id, body, key=None):
    return client.patch(
        f"{BASE}/topology/links/{link_id}",
        json=body,
        headers=headers(session["csrf_token"], key=key),
    )


def _trace(client, session, body):
    opts = headers(session["csrf_token"])
    opts.pop("Idempotency-Key", None)
    return client.post(f"{BASE}/network/trace", json=body, headers=opts)


def test_topology_state_provenance_and_patch_security(start):
    client, session = start()
    unauth = client.application.test_client()
    assert unauth.get(BASE + "/topology/state").status_code == 401
    assert (
        unauth.patch(
            BASE + "/topology/links/link-26",
            json={"disabled": True, "expected_revision": 0},
            headers=headers(session["csrf_token"]),
        ).status_code
        == 401
    )

    state = client.get(BASE + "/topology/state")
    assert state.status_code == 200
    assert state.json["meta"]["source"] == "educational_simulation"
    assert state.json["data"]["topology_revision"] == 0
    assert state.json["data"]["disabled_links"] == []
    assert state.json["data"]["snapshot_provenance"]["runtime_verified"] is False
    assert state.json["data"]["model_provenance"]["runtime_verified"] is False

    # Public snapshot stays raw saved provenance
    pub = client.get(BASE + "/topology")
    assert pub.json["meta"]["source"] == "saved_packet_tracer_snapshot"
    assert pub.json["data"]["source"]["runtime_verified"] is False

    # Origin, CSRF, query param, and Idempotency-Key enforcement on PATCH (CTO-14)
    for bad_headers in (
        headers("wrong"),
        headers(session["csrf_token"], origin="https://evil.invalid"),
        {},
    ):
        assert (
            client.patch(
                BASE + "/topology/links/link-26",
                json={"disabled": True, "expected_revision": 0},
                headers=bad_headers,
            ).status_code
            == 403
        )
    no_key = headers(session["csrf_token"])
    no_key.pop("Idempotency-Key")
    assert (
        client.patch(
            BASE + "/topology/links/link-26",
            json={"disabled": True, "expected_revision": 0},
            headers=no_key,
        ).status_code
        == 400
    )
    assert (
        _patch(
            client,
            session,
            "link-26?extra=1",
            {"disabled": True, "expected_revision": 0},
        ).status_code
        == 400
    )
    assert (
        _patch(
            client,
            session,
            "link-99",
            {"disabled": True, "expected_revision": 0},
        ).status_code
        == 404
    )
    for bad_body in (
        {"disabled": "yes", "expected_revision": 0},
        {"disabled": 1, "expected_revision": 0},
        {"disabled": True, "expected_revision": -1},
        {"disabled": True},
        {"disabled": True, "expected_revision": 0, "extra": 1},
    ):
        assert _patch(client, session, "link-26", bad_body).status_code == 422


def test_patch_canonical_route_identity_noop_and_isolation(app, start):
    client_a, sess_a = start(seed=10)
    client_b, sess_b = start(seed=20)

    # Reuse identical Idempotency-Key on two DIFFERENT link targets (CTO-16)
    first = _patch(
        client_a,
        sess_a,
        "link-26",
        {"disabled": True, "expected_revision": 0},
        key="shared-link-key",
    )
    assert first.status_code == 200
    assert first.json["data"]["changed"] is True
    assert first.json["data"]["topology_revision"] == 1
    assert first.json["data"]["disabled_links"] == ["link-26"]

    # Replay on link-26 returns identical cached result
    replay = _patch(
        client_a,
        sess_a,
        "link-26",
        {"disabled": True, "expected_revision": 0},
        key="shared-link-key",
    )
    assert replay.status_code == 200
    assert replay.json["data"] == first.json["data"]

    # Conflict on link-26 with same key and different body
    assert (
        _patch(
            client_a,
            sess_a,
            "link-26",
            {"disabled": False, "expected_revision": 1},
            key="shared-link-key",
        ).status_code
        == 409
    )

    # Same key on link-27 succeeds independently (not collided with link-26)
    second = _patch(
        client_a,
        sess_a,
        "link-27",
        {"disabled": True, "expected_revision": 1},
        key="shared-link-key",
    )
    assert second.status_code == 200
    assert second.json["data"]["topology_revision"] == 2
    assert second.json["data"]["disabled_links"] == ["link-26", "link-27"]

    # No-op PATCH does not advance topology_revision or emit misleading event
    events_before = len(client_a.get(BASE + "/events").json["data"]["items"])
    noop = _patch(
        client_a,
        sess_a,
        "link-26",
        {"disabled": True, "expected_revision": 2},
    )
    assert noop.status_code == 200
    assert noop.json["data"]["changed"] is False
    assert noop.json["data"]["topology_revision"] == 2
    assert noop.json["data"]["event_seq"] is None
    assert len(client_a.get(BASE + "/events").json["data"]["items"]) == events_before

    # Stale revision returns 409
    assert (
        _patch(
            client_a,
            sess_a,
            "link-28",
            {"disabled": True, "expected_revision": 0},
        ).status_code
        == 409
    )

    # Session B remains completely isolated at baseline
    state_b = client_b.get(BASE + "/topology/state").json["data"]
    assert state_b["topology_revision"] == 0
    assert state_b["disabled_links"] == []
    trace_b = _trace(
        client_b,
        sess_b,
        {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
    ).json["data"]
    assert trace_b["route_cost"] == 1
    assert trace_b["uses_backup"] is False


def test_failover_departments_acl_and_readonly_trace(start, owner):
    client, session = start()

    # Create a pending incident before link changes to verify M03-A boundary
    inc = client.post(
        BASE + "/incidents/generate",
        json={"scenario": "fire_multi"},
        headers=headers(session["csrf_token"]),
    ).json["data"]
    pending_before = [n["status"] for n in inc["notifications"]]
    assert all(s == "pending" for s in pending_before)

    # Disable link-26 -> Hospital reroutes via PRouter + link-33 (cost 101)
    p1 = _patch(client, session, "link-26", {"disabled": True, "expected_revision": 0})
    assert p1.status_code == 200
    snap_before = owner.execute(
        "SELECT version,ordinary_commands,writes,event_seq,sim_time_s,topology_revision FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone()

    # Trace works without Idempotency-Key, validates CSRF/origin, and makes zero persistent changes
    bad_csrf = headers("wrong")
    assert (
        client.post(
            BASE + "/network/trace",
            json={"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
            headers=bad_csrf,
        ).status_code
        == 403
    )
    tr = _trace(
        client,
        session,
        {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
    )
    assert tr.status_code == 200
    assert tr.json["data"]["outcome"] == "permitted"
    assert tr.json["data"]["uses_backup"] is True
    assert tr.json["data"]["disabled_links"] == ["link-26"]
    assert tr.json["data"]["route_cost"] == 101
    assert tr.json["data"]["topology_revision"] == 1
    assert "PRouter" in tr.json["data"]["logical_route"]

    # ACL deny and permit via API
    staff_ftp = _trace(
        client,
        session,
        {"source_id": "HStaff1", "destination_id": "FTP", "protocol": "ftp"},
    )
    assert staff_ftp.status_code == 200
    assert staff_ftp.json["data"]["outcome"] == "blocked_by_acl"
    assert staff_ftp.json["data"]["acl"]["decision"] == "deny"

    ops_ftp = _trace(
        client,
        session,
        {"source_id": "HOp1", "destination_id": "FTP", "protocol": "ftp", "port": 21},
    )
    assert ops_ftp.status_code == 200
    assert ops_ftp.json["data"]["outcome"] == "permitted"
    assert ops_ftp.json["data"]["acl"]["decision"] == "permit"

    # Unknown device / auxiliary power device / unsupported protocol rejected cleanly
    assert (
        _trace(
            client,
            session,
            {"source_id": "Nope", "destination_id": "HTTP", "protocol": "http"},
        ).status_code
        == 404
    )
    assert (
        _trace(
            client,
            session,
            {
                "source_id": "Power Distribution Device0",
                "destination_id": "HTTP",
                "protocol": "http",
            },
        ).status_code
        == 422
    )
    assert (
        _trace(
            client,
            session,
            {"source_id": "HOp1", "destination_id": "HTTP", "protocol": "telnet"},
        ).status_code
        == 422
    )

    # Confirm read-only trace produced ZERO session or event mutations
    snap_after = owner.execute(
        "SELECT version,ordinary_commands,writes,event_seq,sim_time_s,topology_revision FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone()
    assert snap_after == snap_before

    # Trunk failure link-19: HRouter reachable, HOp1 endpoint unreachable on /departments
    p2 = _patch(client, session, "link-19", {"disabled": True, "expected_revision": 1})
    assert p2.status_code == 200
    depts = {d["id"]: d for d in client.get(BASE + "/departments").json["data"]}
    assert depts["hospital"]["router_reachable"] is True
    assert depts["hospital"]["endpoint_reachable"] is False
    assert depts["hospital"]["reachability"] == "modeled_unreachable"
    assert depts["fire"]["reachability"] == "modeled_reachable"

    # Pending notifications on existing incident untouched by link toggles (M03-A boundary)
    inc_after = client.get(BASE + f"/incidents/{inc['id']}").json["data"]
    assert [n["status"] for n in inc_after["notifications"]] == pending_before

    # Restoration recovers primary cost-1 route
    assert (
        _patch(
            client, session, "link-26", {"disabled": False, "expected_revision": 2}
        ).status_code
        == 200
    )
    assert (
        _patch(
            client, session, "link-19", {"disabled": False, "expected_revision": 3}
        ).status_code
        == 200
    )
    restored = _trace(
        client,
        session,
        {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
    ).json["data"]
    assert restored["outcome"] == "permitted"
    assert restored["disabled_links"] == []
    assert restored["route_cost"] == 1
    assert restored["uses_backup"] is False


def test_topology_reset_rollback_quota_and_concurrency(app, start, owner, monkeypatch):
    client, session = start()
    other_client, other_session = start(seed=99)
    assert (
        _patch(
            other_client,
            other_session,
            "link-28",
            {"disabled": True, "expected_revision": 0},
        ).status_code
        == 200
    )

    assert (
        _patch(
            client,
            session,
            "link-26",
            {"disabled": True, "expected_revision": 0},
            key="pre-reset-patch",
        ).status_code
        == 200
    )
    # Injected failure inside append_event rolls back topology_overrides, revision, and counters
    from rescuenet import network as net_api

    def fail_topology_event(*args, **kwargs):
        raise psycopg.OperationalError("injected topology event failure")

    before_rb = owner.execute(
        "SELECT version,ordinary_commands,writes,topology_revision FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone()
    with monkeypatch.context() as patch:
        patch.setattr(net_api, "append_event", fail_topology_event)
        rb = _patch(
            client,
            session,
            "link-30",
            {"disabled": True, "expected_revision": 1},
            key="rb-key",
        )
    assert rb.status_code == 503
    assert (
        owner.execute(
            "SELECT version,ordinary_commands,writes,topology_revision FROM demo_sessions WHERE id=%s",
            (session["id"],),
        ).fetchone()
        == before_rb
    )
    assert client.get(BASE + "/topology/state").json["data"]["disabled_links"] == [
        "link-26"
    ]

    # Reset clears caller overrides, advances topology_revision monotonically, tombstones receipt (CTO-17)
    cur = client.get(BASE + "/session").json["data"]
    reset_resp = client.post(
        BASE + "/session/reset",
        json={"expected_version": cur["version"]},
        headers=headers(session["csrf_token"]),
    )
    assert reset_resp.status_code == 200
    assert reset_resp.json["data"]["topology_revision"] == 2
    state_after = client.get(BASE + "/topology/state").json["data"]
    assert state_after["topology_revision"] == 2
    assert state_after["disabled_links"] == []
    # Stale pre-reset receipt and stale expected_revision both rejected with 409
    assert (
        _patch(
            client,
            session,
            "link-26",
            {"disabled": True, "expected_revision": 0},
            key="pre-reset-patch",
        ).status_code
        == 409
    )
    assert (
        _patch(
            client,
            session,
            "link-26",
            {"disabled": True, "expected_revision": 1},
        ).status_code
        == 409
    )
    # Other session's overrides untouched
    assert other_client.get(BASE + "/topology/state").json["data"][
        "disabled_links"
    ] == ["link-28"]

    # Concurrent PATCH race at same revision: exactly 1 succeeds, 3 get 409
    cookie = client.get_cookie("rescuenet", path=BASE)
    barrier = Barrier(4)

    def race_patch(lid):
        c = app.test_client()
        c.set_cookie("rescuenet", cookie.value, path=BASE)
        barrier.wait(timeout=10)
        return _patch(c, session, lid, {"disabled": True, "expected_revision": 2})

    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(
            executor.map(race_patch, ("link-26", "link-27", "link-28", "link-29"))
        )
    assert sorted(r.status_code for r in results) == [200, 409, 409, 409]
    assert client.get(BASE + "/topology/state").json["data"]["topology_revision"] == 3

    # Concurrent PATCH vs reset serialization
    cur = client.get(BASE + "/session").json["data"]
    barrier2 = Barrier(2)

    def race_op(kind):
        c = app.test_client()
        c.set_cookie("rescuenet", cookie.value, path=BASE)
        barrier2.wait(timeout=10)
        if kind == "patch":
            return _patch(
                c, session, "link-30", {"disabled": True, "expected_revision": 3}
            )
        return c.post(
            BASE + "/session/reset",
            json={"expected_version": cur["version"]},
            headers=headers(session["csrf_token"]),
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        p_res, r_res = executor.map(race_op, ("patch", "reset"))
    assert p_res.status_code in (200, 409)
    assert r_res.status_code in (200, 409)

    # Quota enforcement on PATCH (ordinary 120/60s cap)
    owner.execute(
        "UPDATE demo_sessions SET writes=120,window_start=now() WHERE id=%s",
        (session["id"],),
    )
    rev = client.get(BASE + "/topology/state").json["data"]["topology_revision"]
    assert (
        _patch(
            client, session, "link-30", {"disabled": True, "expected_revision": rev}
        ).status_code
        == 429
    )


def test_cto19_cto21_cto22_validation_and_provenance(start):
    client, session = start()

    # CTO-19: malformed/escaped/oversized link identifiers return controlled 404, never 500.
    for bad_link in (
        "%5C1",
        "%5Cg%3C1%3E",
        "link%2026",
        "link-" + "a" * 80,
        "link$26",
        "link-99",
    ):
        resp = _patch(
            client, session, bad_link, {"disabled": True, "expected_revision": 0}
        )
        assert resp.status_code == 404
        assert resp.json["error"]["code"] == "not_found"

    assert client.get(f"{BASE}/incidents/not-a-uuid").status_code == 404

    # CTO-21: Layer 2 switches rejected for IP trace endpoints with 422.
    for sw in ("CentralSwitch", "HSwitch", "SSwitch"):
        bad = _trace(
            client,
            session,
            {"source_id": sw, "destination_id": "HTTP", "protocol": "icmp"},
        )
        assert bad.status_code == 422

    # CTO-20 & CTO-22: normalized tuple ACL and consistent model_provenance across endpoints.
    state = client.get(f"{BASE}/topology/state").json["data"]
    tr_named = _trace(
        client,
        session,
        {"source_id": "HOp1", "destination_id": "HTTP", "protocol": "http", "port": 80},
    )
    tr_other = _trace(
        client,
        session,
        {
            "source_id": "HOp1",
            "destination_id": "HTTP",
            "protocol": "other_ip",
            "mode": "tcp",
            "port": 80,
        },
    )
    assert tr_named.status_code == 200
    assert tr_other.status_code == 200
    assert tr_named.json["data"]["outcome"] == "permitted"
    assert tr_named.json["data"]["acl"] == tr_other.json["data"]["acl"]
    assert tr_named.json["data"]["model_provenance"] == state["model_provenance"]
    assert (
        tr_named.json["data"]["model_provenance"]["snapshot_source"] == "cnproject.pkt"
    )


def test_concurrent_trace_repeatable_read_snapshot_consistency(
    app, start, owner, monkeypatch
):
    from rescuenet import network as net_api

    client, session = start()
    real_disabled_links = net_api._disabled_links
    entered_patch = Event()
    patch_done = Event()
    trace_results = {}

    def paused_trace_patch_race():
        c = app.test_client()
        cookie = client.get_cookie("rescuenet", path=BASE)
        c.set_cookie("rescuenet", cookie.value, path=BASE)
        trace_results["patch_race"] = _trace(
            c,
            session,
            {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
        )

    def hook_patch_race(conn, sid):
        entered_patch.set()
        assert patch_done.wait(timeout=10)
        return real_disabled_links(conn, sid)

    with monkeypatch.context() as mp:
        mp.setattr(net_api, "_disabled_links", hook_patch_race)
        with ThreadPoolExecutor(max_workers=1) as pool:
            fut = pool.submit(paused_trace_patch_race)
            assert entered_patch.wait(timeout=10)
            # Commit concurrent PATCH via unpatched helper using real function
            mp.setattr(net_api, "_disabled_links", real_disabled_links)
            p_res = _patch(
                client, session, "link-26", {"disabled": True, "expected_revision": 0}
            )
            assert p_res.status_code == 200
            patch_done.set()
            fut.result(timeout=10)

    r1 = trace_results["patch_race"]
    assert r1.status_code == 200
    d1 = r1.json["data"]
    assert d1["topology_revision"] == 0
    assert d1["route_cost"] == 1
    assert d1["uses_backup"] is False
    assert "link-26" in d1["physical_links"]

    # After trace commits/finishes, fresh trace observes revision 1 failover route.
    after_patch = _trace(
        client,
        session,
        {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
    ).json["data"]
    assert after_patch["topology_revision"] == 1
    assert after_patch["route_cost"] == 101
    assert after_patch["uses_backup"] is True

    # Repeat deterministic pause during concurrent /session/reset (revision 1 -> 2).
    entered_reset = Event()
    reset_done = Event()
    cur = client.get(BASE + "/session").json["data"]
    before_counters = owner.execute(
        "SELECT version,ordinary_commands,writes,event_seq,sim_time_s FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone()

    def paused_trace_reset_race():
        c = app.test_client()
        cookie = client.get_cookie("rescuenet", path=BASE)
        c.set_cookie("rescuenet", cookie.value, path=BASE)
        trace_results["reset_race"] = _trace(
            c,
            session,
            {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
        )

    def hook_reset_race(conn, sid):
        entered_reset.set()
        assert reset_done.wait(timeout=10)
        return real_disabled_links(conn, sid)

    with monkeypatch.context() as mp:
        mp.setattr(net_api, "_disabled_links", hook_reset_race)
        with ThreadPoolExecutor(max_workers=1) as pool:
            fut = pool.submit(paused_trace_reset_race)
            assert entered_reset.wait(timeout=10)
            mp.setattr(net_api, "_disabled_links", real_disabled_links)
            r_res = client.post(
                BASE + "/session/reset",
                json={"expected_version": cur["version"]},
                headers=headers(session["csrf_token"]),
            )
            assert r_res.status_code == 200
            reset_done.set()
            fut.result(timeout=10)

    r2 = trace_results["reset_race"]
    assert r2.status_code == 200
    d2 = r2.json["data"]
    assert d2["topology_revision"] == 1
    assert d2["route_cost"] == 101
    assert d2["uses_backup"] is True
    assert "link-33" in d2["physical_links"]

    # Confirm post-reset trace sees clean revision 2 and reset itself only advanced once.
    after_reset = _trace(
        client,
        session,
        {"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
    ).json["data"]
    assert after_reset["topology_revision"] == 2
    assert after_reset["route_cost"] == 1
    assert after_reset["uses_backup"] is False
    # Verify trace alone emits no extra events (only the reset incremented event_seq by 0 since reset deletes events)
    after_counters = owner.execute(
        "SELECT version,ordinary_commands,writes,event_seq,sim_time_s FROM demo_sessions WHERE id=%s",
        (session["id"],),
    ).fetchone()
    # Reset bumped version by 1, cleared sim_time_s/event_seq; ordinary_commands & writes unchanged.
    assert after_counters[1] == before_counters[1]
    assert after_counters[2] == before_counters[2]
