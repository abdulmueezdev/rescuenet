import hashlib
import os
import secrets
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

import psycopg
import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from conftest import BASE, ORIGIN, headers

from rescuenet.db import EXPECTED_SCHEMA_REVISION, transaction


def test_migration_and_roles(owner, db_urls):
    root = Path(__file__).parents[1]
    assert ScriptDirectory.from_config(
        Config(str(root / "alembic.ini"))
    ).get_heads() == [EXPECTED_SCHEMA_REVISION]
    assert owner.execute("SELECT version_num FROM alembic_version").fetchone() == (
        "0004",
    )
    with psycopg.connect(db_urls[0]) as db:
        assert db.execute(
            "SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user"
        ).fetchone() == (False, False, False)
        assert db.execute(
            "SELECT has_table_privilege('alembic_version','SELECT')"
        ).fetchone()[0]
        for perm in ("INSERT", "UPDATE", "DELETE", "TRUNCATE"):
            assert not db.execute(
                "SELECT has_table_privilege('alembic_version',%s)", (perm,)
            ).fetchone()[0]
        for table, perm in (
            ("events", "UPDATE"),
            ("departments", "UPDATE"),
            ("demo_sessions", "DELETE"),
            ("idempotency_keys", "DELETE"),
            ("allocations", "DELETE"),
            ("notifications", "DELETE"),
            ("resource_pools", "UPDATE"),
        ):
            assert not db.execute(
                "SELECT has_table_privilege(%s,%s)", (table, perm)
            ).fetchone()[0]
        assert db.execute(
            "SELECT has_function_privilege(current_user,'public.cleanup_expired_demo_sessions(integer)','EXECUTE')"
        ).fetchone()[0]
        assert not db.execute(
            "SELECT has_function_privilege('public','public.cleanup_expired_demo_sessions(integer)','EXECUTE')"
        ).fetchone()[0]
        assert db.execute("SELECT has_table_privilege('events','DELETE')").fetchone()[0]
        assert db.execute(
            "SELECT has_table_privilege('topology_overrides','INSERT')"
        ).fetchone()[0]
        assert db.execute(
            "SELECT has_table_privilege('topology_overrides','DELETE')"
        ).fetchone()[0]
        assert db.execute(
            "SELECT has_column_privilege(current_user,'topology_overrides','disabled','UPDATE')"
        ).fetchone()[0]
        assert not db.execute(
            "SELECT has_column_privilege(current_user,'topology_overrides','link_id','UPDATE')"
        ).fetchone()[0]
        assert db.execute(
            "SELECT has_column_privilege(current_user,'allocations','units','UPDATE')"
        ).fetchone()[0]
        for table, column in (
            ("notifications", "status"),
            ("notifications", "updated_at"),
            ("notifications", "path_trace"),
            ("notifications", "attempt_count"),
            ("notifications", "ack_trace"),
            ("allocations", "status"),
            ("allocations", "released_at"),
            ("incidents", "status"),
        ):
            assert db.execute(
                "SELECT has_column_privilege(current_user,%s,%s,'UPDATE')",
                (table, column),
            ).fetchone()[0]
        for col in (
            "department_id",
            "required_resources",
            "incident_id",
            "session_id",
            "created_at",
        ):
            assert not db.execute(
                "SELECT has_column_privilege(current_user,'notifications',%s,'UPDATE')",
                (col,),
            ).fetchone()[0]


def test_upgrade_from_0001_preserves_data(app, upgrade_url, upgrade_runtime_url):
    root = Path(__file__).parents[1]
    original_url = app.config["DATABASE_URL"]
    try:
        app.config["DATABASE_URL"] = upgrade_runtime_url
        at_0001 = app.test_client().get(BASE + "/ready")
        assert at_0001.status_code == 503
        assert at_0001.json["error"]["code"] == "schema_not_ready"

        res_0003 = subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "0003"],
            cwd=root,
            env={**os.environ, "MIGRATION_DATABASE_URL": upgrade_url},
            capture_output=True,
            text=True,
            check=False,
        )
        assert res_0003.returncode == 0, res_0003.stderr
        with psycopg.connect(upgrade_url, autocommit=True) as db:
            db.execute("GRANT SELECT ON alembic_version TO rescuenet_runtime")
        at_0003 = app.test_client().get(BASE + "/ready")
        assert at_0003.status_code == 503
        assert at_0003.json["error"]["code"] == "schema_not_ready"

        result = subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=root,
            env={**os.environ, "MIGRATION_DATABASE_URL": upgrade_url},
            capture_output=True,
            text=True,
            check=False,
        )
        assert result.returncode == 0, result.stderr
        with psycopg.connect(upgrade_url) as db:
            db.execute((root / "migrations/grants.sql").read_text())
            assert db.execute("SELECT version_num FROM alembic_version").fetchone() == (
                "0004",
            )
        at_head = app.test_client().get(BASE + "/ready")
        assert at_head.status_code == 200
        assert at_head.json["data"]["status"] == "ready"
    finally:
        app.config["DATABASE_URL"] = original_url

    with psycopg.connect(upgrade_url) as db:
        row = db.execute(
            """SELECT k.route,k.key,k.response_json,s.ordinary_commands,
               s.version,
               i.status,n.attempt_count,n.path_trace,n.ack_trace
               FROM idempotency_keys k JOIN demo_sessions s ON s.id=k.session_id
               JOIN incidents i ON i.session_id=s.id
               JOIN notifications n ON n.incident_id=i.id"""
        ).fetchone()
        assert row == (
            "/api/v1/incidents",
            "legacy",
            {"data": {"legacy": True}},
            500,
            750,
            "classified",
            0,
            None,
            None,
        )
        with psycopg.connect(upgrade_url, autocommit=True) as check_db:
            with pytest.raises(psycopg.errors.CheckViolation):
                check_db.execute("UPDATE notifications SET attempt_count=6")
            with pytest.raises(psycopg.errors.CheckViolation):
                check_db.execute(
                    "UPDATE notifications SET path_trace=%s::jsonb",
                    (f'{{"pad":"{"x" * 8200}"}}',),
                )
            with pytest.raises(psycopg.errors.CheckViolation):
                check_db.execute(
                    "UPDATE notifications SET ack_trace=%s::jsonb",
                    (f'{{"pad":"{"x" * 4100}"}}',),
                )
        assert db.execute(
            """SELECT character_maximum_length FROM information_schema.columns
               WHERE table_name='idempotency_keys' AND column_name='route'"""
        ).fetchone() == (256,)


def test_ready_and_timeouts(app, empty_url):
    assert app.test_client().get(BASE + "/ready").json["data"]["status"] == "ready"
    with app.app_context(), transaction() as db:
        for setting, value in (
            ("TIMEZONE", "UTC"),
            ("statement_timeout", "3s"),
            ("lock_timeout", "1500ms"),
            ("idle_in_transaction_session_timeout", "3s"),
        ):
            assert db.exec_driver_sql(f"SHOW {setting}").scalar_one() == value

    # Fresh database with zero schema must fail closed (503 schema_not_ready) while health stays 200.
    original_url = app.config["DATABASE_URL"]
    try:
        app.config["DATABASE_URL"] = empty_url
        empty_ready = app.test_client().get(BASE + "/ready")
        assert empty_ready.status_code == 503
        assert empty_ready.json["error"]["code"] == "schema_not_ready"
        assert app.test_client().get(BASE + "/health").status_code == 200
    finally:
        app.config["DATABASE_URL"] = original_url

    app.config["DATABASE_URL"] = (
        "host=127.0.0.1 port=1 dbname=rescuenet_test connect_timeout=1"
    )
    unavailable = app.test_client().get(BASE + "/ready")
    assert unavailable.status_code == 503
    assert unavailable.json["error"]["code"] == "database_unavailable"
    assert b"rescuenet_test" not in unavailable.data


def test_session_security(app, start, owner):
    client, session = start()
    assert session["version"] == 0
    cookie = client.get_cookie("rescuenet", path=BASE)
    assert cookie.http_only and not cookie.secure and cookie.same_site == "Lax"
    assert owner.execute(
        "SELECT token_hash FROM demo_sessions WHERE id=%s", (session["id"],)
    ).fetchone() == (hashlib.sha256(cookie.value.encode()).digest(),)
    assert client.get(BASE + "/session").json["data"] == session
    assert app.test_client().get(BASE + "/session").status_code == 401
    assert client.get(BASE + "/session?session_id=other").status_code == 400
    for bad in (
        headers("wrong"),
        headers(session["csrf_token"], origin="https://evil.invalid"),
        {},
    ):
        assert (
            client.post(
                BASE + "/session/reset", json={"expected_version": 0}, headers=bad
            ).status_code
            == 403
        )
    owner.execute(
        "UPDATE demo_sessions SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE id=%s",
        (session["id"],),
    )
    assert client.get(BASE + "/session").status_code == 401
    assert (
        client.post(
            BASE + "/session/reset",
            headers=headers(session["csrf_token"]),
            json={"expected_version": 0},
        ).status_code
        == 401
    )


@pytest.mark.parametrize("cookie_name", ["rescuenet", "rescuenet_acceptance"])
def test_secure_creation_and_replay(app, cookie_name):
    app.config["DEMO_COOKIE_NAME"] = cookie_name
    app.config.update(
        COOKIE_SECURE=True, ALLOWED_ORIGINS=("https://example.test", ORIGIN)
    )
    client = app.test_client()
    assert (
        client.post(BASE + "/sessions", json={}, headers=headers()).status_code == 403
    )
    url = "https://example.test/api/v1/sessions"
    opts = headers(origin="https://example.test")
    response = client.post(url, json={}, headers=opts)
    cookie = client.get_cookie(cookie_name, domain="example.test", path=BASE)
    assert cookie and cookie.secure and cookie.http_only and cookie.same_site == "Lax"
    assert client.post(url, json={}, headers=opts).json["data"] == response.json["data"]
    assert client.post(url, json={"seed": 1}, headers=opts).status_code == 409


def test_pools_and_reset(start, owner):
    client, s = start()
    rows = client.get(BASE + "/departments").json["data"]
    assert {r["resource_kind"]: r["available"] for r in rows} == {
        "ambulance": 4,
        "patrol": 4,
        "fire_engine": 3,
        "rescue_team": 3,
    }
    assert all(
        r["reachability"] == "modeled_reachable"
        and r["router_reachable"]
        and r["endpoint_reachable"]
        and r["reachability_source"] == "educational_simulation"
        and r["available"] == r["capacity"]
        for r in rows
    )
    with pytest.raises(psycopg.errors.CheckViolation):
        owner.execute(
            "UPDATE resource_pools SET capacity=-1 WHERE session_id=%s", (s["id"],)
        )
    args = headers(s["csrf_token"])
    for _ in range(2):
        result = client.post(
            BASE + "/session/reset", json={"expected_version": 0}, headers=args
        )
        assert result.json["data"]["version"] == 1
    assert (
        client.post(
            BASE + "/session/reset",
            json={"expected_version": 0},
            headers=headers(s["csrf_token"]),
        ).status_code
        == 409
    )
    assert client.get(BASE + "/departments").json["data"] == rows


def test_ambiguous_commands_rejected(start):
    client, session = start()
    url = BASE + "/session/reset"
    opts = headers(session["csrf_token"])
    for raw in (
        b'{"expected_version":1,"expected_version":0}',
        b'{"expected_version":NaN}',
        b'{"expected_version":"\xff"}',
    ):
        assert (
            client.post(
                url, data=raw, headers=opts, content_type="application/json"
            ).status_code
            == 400
        )
    for bad in (False, -1, 1.0):
        assert (
            client.post(url, json={"expected_version": bad}, headers=opts).status_code
            == 422
        )
    assert client.get(BASE + "/session").json["data"] == session


def test_transaction_budget_rolls_back(start, monkeypatch):
    client, session = start()
    times = iter((0, 8))
    with monkeypatch.context() as patch:
        patch.setattr("rescuenet.db.monotonic", lambda: next(times))
        result = client.post(
            BASE + "/incidents/generate",
            json={},
            headers=headers(session["csrf_token"]),
        )
    assert result.status_code == 503
    assert client.get(BASE + "/session").json["data"] == session
    assert client.get(BASE + "/events").json["data"]["items"] == []


def _quota_row(owner, sid):
    return owner.execute(
        "SELECT version,ordinary_commands,writes,window_start FROM demo_sessions WHERE id=%s",
        (sid,),
    ).fetchone()


def test_rate_limit_window_rollover_and_invariants(start, owner, monkeypatch):
    client, session = start()
    sid, csrf = session["id"], session["csrf_token"]
    owner.execute(
        "UPDATE demo_sessions SET ordinary_commands=119,writes=119,window_start=now() WHERE id=%s",
        (sid,),
    )
    _, _, _, initial_start = _quota_row(owner, sid)

    ok_120 = client.post(
        BASE + "/simulation/step",
        json={"expected_version": 0, "seconds": 1},
        headers=headers(csrf),
    )
    assert ok_120.status_code == 200
    assert _quota_row(owner, sid) == (1, 120, 120, initial_start)

    blocked_121 = client.post(
        BASE + "/simulation/step",
        json={"expected_version": 1, "seconds": 1},
        headers=headers(csrf),
    )
    assert blocked_121.status_code == 429
    assert blocked_121.headers["Retry-After"] == "60"
    assert _quota_row(owner, sid) == (1, 120, 120, initial_start)

    owner.execute(
        "UPDATE demo_sessions SET window_start=now()-interval '61 seconds' WHERE id=%s",
        (sid,),
    )
    _, _, _, expired_start = _quota_row(owner, sid)
    first_in_new = client.post(
        BASE + "/simulation/step",
        json={"expected_version": 1, "seconds": 1},
        headers=headers(csrf, key="rollover-first"),
    )
    assert first_in_new.status_code == 200
    version, ordinary, writes, rolled_start = _quota_row(owner, sid)
    assert (version, ordinary, writes) == (2, 121, 1)
    assert rolled_start > expired_start

    second_in_new = client.post(
        BASE + "/simulation/step",
        json={"expected_version": 2, "seconds": 1},
        headers=headers(csrf),
    )
    assert second_in_new.status_code == 200
    assert _quota_row(owner, sid) == (3, 122, 2, rolled_start)

    replay_first = client.post(
        BASE + "/simulation/step",
        json={"expected_version": 1, "seconds": 1},
        headers=headers(csrf, key="rollover-first"),
    )
    assert replay_first.status_code == 200
    assert replay_first.json["data"] == first_in_new.json["data"]
    assert _quota_row(owner, sid) == (3, 122, 2, rolled_start)

    owner.execute(
        "UPDATE demo_sessions SET writes=120,window_start=now() WHERE id=%s",
        (sid,),
    )
    _, _, _, saturated_start = _quota_row(owner, sid)
    replay_at_cap = client.post(
        BASE + "/simulation/step",
        json={"expected_version": 1, "seconds": 1},
        headers=headers(csrf, key="rollover-first"),
    )
    assert replay_at_cap.status_code == 200
    assert replay_at_cap.json["data"] == first_in_new.json["data"]
    assert _quota_row(owner, sid) == (3, 122, 120, saturated_start)

    owner.execute(
        "UPDATE demo_sessions SET writes=120,window_start=now()-interval '61 seconds' WHERE id=%s",
        (sid,),
    )
    before_failed = _quota_row(owner, sid)
    assert (
        client.post(
            BASE + "/simulation/step",
            json={"expected_version": 0, "seconds": 1},
            headers=headers(csrf),
        ).status_code
        == 409
    )
    assert _quota_row(owner, sid) == before_failed
    assert (
        client.post(
            BASE + "/simulation/step",
            json={"expected_version": 3, "seconds": 999},
            headers=headers(csrf),
        ).status_code
        == 422
    )
    assert _quota_row(owner, sid) == before_failed

    with monkeypatch.context() as patch:
        patch.setattr(
            "rescuenet.incidents.append_event",
            lambda *args, **kwargs: (_ for _ in ()).throw(
                psycopg.OperationalError("injected rollover failure")
            ),
        )
        rolled_back = client.post(
            BASE + "/simulation/step",
            json={"expected_version": 3, "seconds": 1},
            headers=headers(csrf),
        )
    assert rolled_back.status_code == 503
    assert _quota_row(owner, sid) == before_failed

    owner.execute(
        "UPDATE demo_sessions SET ordinary_commands=500,writes=120,window_start=now()-interval '61 seconds' WHERE id=%s",
        (sid,),
    )
    _, _, _, capped_start = _quota_row(owner, sid)
    lifetime_blocked = client.post(
        BASE + "/simulation/step",
        json={"expected_version": 3, "seconds": 1},
        headers=headers(csrf),
    )
    assert lifetime_blocked.status_code == 429
    assert _quota_row(owner, sid) == (3, 500, 120, capped_start)


def test_recovery_preserves_ordinary_quota_and_window(start, owner):
    client, session = start()
    sid, csrf = session["id"], session["csrf_token"]
    created = client.post(BASE + "/incidents/generate", json={}, headers=headers(csrf))
    assert created.status_code == 201
    incident_id = created.json["data"]["id"]

    owner.execute(
        "UPDATE demo_sessions SET ordinary_commands=500,writes=120,window_start=now()-interval '61 seconds' WHERE id=%s",
        (sid,),
    )
    _, _, _, expired_start = _quota_row(owner, sid)
    assert (
        client.post(
            BASE + "/simulation/step",
            json={"expected_version": 1, "seconds": 1},
            headers=headers(csrf),
        ).status_code
        == 429
    )

    cancelled = client.post(
        BASE + f"/incidents/{incident_id}/transition",
        json={"expected_version": 1, "target": "cancelled"},
        headers=headers(csrf),
    )
    assert cancelled.status_code == 200
    assert _quota_row(owner, sid) == (2, 500, 120, expired_start)

    reset_expired = client.post(
        BASE + "/session/reset",
        json={"expected_version": 2},
        headers=headers(csrf),
    )
    assert reset_expired.status_code == 200
    assert _quota_row(owner, sid) == (3, 500, 120, expired_start)

    c2, s2 = start()
    sid2, csrf2 = s2["id"], s2["csrf_token"]
    owner.execute(
        "UPDATE demo_sessions SET ordinary_commands=120,writes=120,window_start=now() WHERE id=%s",
        (sid2,),
    )
    _, _, _, active_start = _quota_row(owner, sid2)
    assert (
        c2.post(
            BASE + "/simulation/step",
            json={"expected_version": 0, "seconds": 1},
            headers=headers(csrf2),
        ).status_code
        == 429
    )
    reset_active = c2.post(
        BASE + "/session/reset",
        json={"expected_version": 0},
        headers=headers(csrf2),
    )
    assert reset_active.status_code == 200
    assert _quota_row(owner, sid2) == (1, 120, 120, active_start)


def test_concurrent_window_boundary_quota(app, start, owner):
    client, session = start()
    sid, csrf = session["id"], session["csrf_token"]
    owner.execute(
        "UPDATE demo_sessions SET ordinary_commands=120,writes=120,window_start=now()-interval '61 seconds' WHERE id=%s",
        (sid,),
    )
    _, _, _, expired_start = _quota_row(owner, sid)
    cookie = client.get_cookie("rescuenet", path=BASE)
    barrier = Barrier(6)

    def send_rollover(_):
        duplicate = app.test_client()
        duplicate.set_cookie("rescuenet", cookie.value, path=BASE)
        barrier.wait(timeout=10)
        return duplicate.post(
            BASE + "/incidents/generate", json={}, headers=headers(csrf)
        )

    with ThreadPoolExecutor(max_workers=6) as executor:
        rollover_results = list(executor.map(send_rollover, range(6)))
    assert all(r.status_code == 201 for r in rollover_results)
    version, ordinary, writes, rolled_start = _quota_row(owner, sid)
    assert (version, ordinary, writes) == (6, 126, 6)
    assert rolled_start > expired_start

    c2, s2 = start()
    sid2, csrf2 = s2["id"], s2["csrf_token"]
    owner.execute(
        "UPDATE demo_sessions SET ordinary_commands=118,writes=118,window_start=now() WHERE id=%s",
        (sid2,),
    )
    _, _, _, active_start = _quota_row(owner, sid2)
    cookie2 = c2.get_cookie("rescuenet", path=BASE)
    barrier2 = Barrier(6)

    def send_cap(_):
        duplicate = app.test_client()
        duplicate.set_cookie("rescuenet", cookie2.value, path=BASE)
        barrier2.wait(timeout=10)
        return duplicate.post(
            BASE + "/incidents/generate", json={}, headers=headers(csrf2)
        )

    with ThreadPoolExecutor(max_workers=6) as executor:
        cap_results = list(executor.map(send_cap, range(6)))
    assert sorted(r.status_code for r in cap_results) == [
        201,
        201,
        429,
        429,
        429,
        429,
    ]
    assert _quota_row(owner, sid2) == (2, 120, 120, active_start)


def test_cleanup_eligibility_cascade_and_bounds(start, owner, db_urls):
    c_active, active = start()
    active_inc = c_active.post(
        BASE + "/incidents/generate", json={}, headers=headers(active["csrf_token"])
    ).json["data"]
    assert (
        c_active.patch(
            f"{BASE}/topology/links/link-26",
            json={"disabled": True, "expected_revision": 0},
            headers=headers(active["csrf_token"]),
        ).status_code
        == 200
    )

    expired_clients = [start() for _ in range(4)]
    expired_ids = [s["id"] for _, s in expired_clients]
    expired_incident_ids = []
    for idx, (client, sess) in enumerate(expired_clients):
        inc = client.post(
            BASE + "/incidents/generate", json={}, headers=headers(sess["csrf_token"])
        ).json["data"]
        expired_incident_ids.append(inc["id"])
        assert (
            client.post(
                f"{BASE}/incidents/{inc['id']}/dispatch",
                json={"expected_version": 1},
                headers=headers(sess["csrf_token"]),
            ).status_code
            == 200
        )
        assert (
            client.patch(
                f"{BASE}/topology/links/link-26",
                json={"disabled": True, "expected_revision": 0},
                headers=headers(sess["csrf_token"]),
            ).status_code
            == 200
        )
        owner.execute(
            "UPDATE demo_sessions SET created_at=now()-interval '2 days',expires_at=now()-make_interval(mins=>%s) WHERE id=%s",
            ((4 - idx) * 10, sess["id"]),
        )

    try:
        with psycopg.connect(db_urls[0], autocommit=True) as runtime_db:
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                runtime_db.execute("DELETE FROM demo_sessions")
            for bad_limit in (0, -1, 201, None):
                with pytest.raises(
                    (psycopg.errors.InvalidParameterValue, psycopg.DataError)
                ):
                    runtime_db.execute(
                        "SELECT public.cleanup_expired_demo_sessions(%s)", (bad_limit,)
                    )
            first_deleted = runtime_db.execute(
                "SELECT public.cleanup_expired_demo_sessions(2)"
            ).fetchone()[0]
            assert first_deleted == 2
            remaining = {
                str(r[0])
                for r in owner.execute(
                    "SELECT id FROM demo_sessions WHERE id = ANY(%s::uuid[])",
                    (expired_ids,),
                )
            }
            assert remaining == {expired_ids[2], expired_ids[3]}

            second_deleted = runtime_db.execute(
                "SELECT public.cleanup_expired_demo_sessions(10)"
            ).fetchone()[0]
            assert second_deleted == 2

        for table in (
            "demo_sessions",
            "resource_pools",
            "incidents",
            "notifications",
            "allocations",
            "events",
            "topology_overrides",
            "idempotency_keys",
        ):
            col = "id" if table == "demo_sessions" else "session_id"
            assert (
                owner.execute(
                    f"SELECT count(*) FROM {table} WHERE {col} = ANY(%s::uuid[])",
                    (expired_ids,),
                ).fetchone()[0]
                == 0
            )
            assert owner.execute(
                f"SELECT count(*) FROM {table} WHERE {col} = %s::uuid",
                (active["id"],),
            ).fetchone()[0] > 0 or table in ("notifications", "allocations")
        assert c_active.get(f"{BASE}/incidents/{active_inc['id']}").status_code == 200
    finally:
        owner.execute(
            "DELETE FROM demo_sessions WHERE id = ANY(%s::uuid[])",
            ([active["id"], *expired_ids],),
        )


def test_cleanup_storage_cap_and_concurrent_issuance(app, start, owner, db_urls):
    existing = owner.execute("SELECT count(*) FROM demo_sessions").fetchone()[0]
    needed = 1000 - existing
    seeded_ids = []
    try:
        rows = owner.execute(
            """INSERT INTO demo_sessions(token_hash,seed,created_at,expires_at)
               SELECT decode(md5(g::text || %s) || md5(%s || g::text),'hex'),
                      g,
                      now()-interval '2 days',
                      now()-interval '1 day'
               FROM generate_series(1,%s) AS g
               RETURNING id""",
            (secrets.token_hex(8), secrets.token_hex(8), needed),
        ).fetchall()
        seeded_ids = [str(r[0]) for r in rows]
        assert owner.execute("SELECT count(*) FROM demo_sessions").fetchone()[0] == 1000

        # Issuance cleans a bounded batch of expired sessions rather than blocking at 429.
        client, session = start()
        seeded_ids.append(session["id"])
        total_after = owner.execute("SELECT count(*) FROM demo_sessions").fetchone()[0]
        assert total_after == 901

        # Concurrent bounded cleanup + session creation remains consistent with active preservation.
        assert (
            owner.execute(
                "SELECT count(*) FROM demo_sessions WHERE expires_at <= now()"
            ).fetchone()[0]
            >= 500
        )
        barrier = Barrier(6)

        def worker(idx):
            if idx % 2 == 0:
                with psycopg.connect(db_urls[0], autocommit=True) as rt:
                    barrier.wait(timeout=10)
                    return (
                        "cleanup",
                        rt.execute(
                            "SELECT public.cleanup_expired_demo_sessions(10)"
                        ).fetchone()[0],
                    )
            c = app.test_client()
            barrier.wait(timeout=10)
            resp = c.post(
                BASE + "/sessions", json={"seed": idx + 10}, headers=headers()
            )
            return (
                "start",
                resp.status_code,
                resp.json["data"]["id"] if resp.status_code == 201 else None,
            )

        with ThreadPoolExecutor(max_workers=6) as executor:
            results = list(executor.map(worker, range(6)))
        for item in results:
            if item[0] == "start":
                assert item[1] == 201
                seeded_ids.append(item[2])
        assert (
            owner.execute(
                "SELECT count(*) FROM demo_sessions WHERE id=%s", (session["id"],)
            ).fetchone()[0]
            == 1
        )

        # If all 1,000 sessions are active (unexpired), creation stays strictly capped at 429.
        owner.execute(
            "UPDATE demo_sessions SET expires_at=now()+interval '1 day' WHERE id = ANY(%s::uuid[])",
            (seeded_ids,),
        )
        current_count = owner.execute("SELECT count(*) FROM demo_sessions").fetchone()[
            0
        ]
        if current_count < 1000:
            extra = owner.execute(
                """INSERT INTO demo_sessions(token_hash,seed,created_at,expires_at)
                   SELECT decode(md5(g::text || %s) || md5(%s || g::text),'hex'),
                          g,
                          now()-interval '2 hours',
                          now()+interval '1 day'
                   FROM generate_series(1,%s) AS g
                   RETURNING id""",
                (secrets.token_hex(8), secrets.token_hex(8), 1000 - current_count),
            ).fetchall()
            seeded_ids.extend(str(r[0]) for r in extra)

        blocked = app.test_client().post(
            BASE + "/sessions", json={"seed": 99}, headers=headers()
        )
        assert blocked.status_code == 429
        assert blocked.headers["Retry-After"] == "60"
        assert (
            owner.execute(
                "SELECT count(*) FROM demo_sessions WHERE expires_at > now()"
            ).fetchone()[0]
            == 1000
        )
    finally:
        if seeded_ids:
            owner.execute(
                "DELETE FROM demo_sessions WHERE id = ANY(%s::uuid[])",
                (seeded_ids,),
            )


def test_cleanup_runner_script(start, owner, db_urls):
    sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
    from cleanup_sessions import cleanup_batches, main

    _, expired = start()
    owner.execute(
        "UPDATE demo_sessions SET created_at=now()-interval '2 days',expires_at=now()-interval '1 hour' WHERE id=%s",
        (expired["id"],),
    )
    try:
        batches, deleted = cleanup_batches(db_urls[0], batch_size=50, max_batches=5)
        assert batches == 1 and deleted >= 1
        assert (
            owner.execute(
                "SELECT count(*) FROM demo_sessions WHERE id=%s", (expired["id"],)
            ).fetchone()[0]
            == 0
        )
        assert main(["--batch-size", "0"]) == 2
    finally:
        owner.execute("DELETE FROM demo_sessions WHERE id=%s", (expired["id"],))


def test_read_and_trace_traffic_protection(app, start):
    from unittest.mock import patch

    import rescuenet.sessions as sess_mod

    app.config.update(READ_RATE_LIMIT=2, TRACE_RATE_LIMIT=2)
    c1, s1 = start()
    c2, s2 = start()
    assert c1.get(BASE + "/session").status_code == 200
    assert c1.get(BASE + "/departments").status_code == 200
    with patch("rescuenet.sessions.transaction", wraps=sess_mod.transaction) as tx:
        blocked_read = c1.get(BASE + "/incidents")
        assert blocked_read.status_code == 429
        assert blocked_read.headers["Retry-After"] == "60"
        assert tx.call_count == 0
    assert c2.get(BASE + "/departments").status_code == 200

    trace_headers = headers(s1["csrf_token"])
    trace_headers.pop("Idempotency-Key")
    assert (
        c1.post(
            BASE + "/labs/ospf/trace",
            json={"scenario": "hospital"},
            headers=trace_headers,
        ).status_code
        == 200
    )
    assert (
        c1.post(
            BASE + "/network/trace",
            json={"source_id": "HTTP", "destination_id": "HOp1", "protocol": "icmp"},
            headers=trace_headers,
        ).status_code
        == 200
    )
    with patch("rescuenet.sessions.transaction", wraps=sess_mod.transaction) as tx:
        blocked_trace = c1.post(
            BASE + "/labs/ospf/trace",
            json={"scenario": "hospital"},
            headers=trace_headers,
        )
        assert blocked_trace.status_code == 429
        assert blocked_trace.headers["Retry-After"] == "60"
        assert tx.call_count == 0
    h2 = headers(s2["csrf_token"])
    h2.pop("Idempotency-Key")
    assert (
        c2.post(
            BASE + "/labs/ospf/trace", json={"scenario": "hospital"}, headers=h2
        ).status_code
        == 200
    )


def test_unknown_cookie_flood_blocked_before_db(app):
    from unittest.mock import patch

    import rescuenet.sessions as sess_mod

    app.config.update(AUTH_MISS_LIMIT=2)
    c = app.test_client()
    with patch("rescuenet.sessions.transaction", wraps=sess_mod.transaction) as tx:
        for ch in ("A", "B"):
            c.set_cookie("rescuenet", ch * 43, path=BASE)
            assert c.get(BASE + "/departments").status_code == 401
        assert tx.call_count == 2
        c.set_cookie("rescuenet", "C" * 43, path=BASE)
        blocked = c.get(BASE + "/departments")
        assert blocked.status_code == 429
        assert blocked.headers["Retry-After"] == "60"
        assert tx.call_count == 2
