import hashlib
import os
import subprocess
import sys
from pathlib import Path

import psycopg
import pytest
from conftest import BASE, ORIGIN, headers

from rescuenet.db import transaction


def test_migration_and_roles(owner, db_urls):
    assert owner.execute("SELECT version_num FROM alembic_version").fetchone() == (
        "0002",
    )
    with psycopg.connect(db_urls[0]) as db:
        assert db.execute(
            "SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user"
        ).fetchone() == (False, False, False)
        for table, perm in (
            ("events", "UPDATE"),
            ("departments", "UPDATE"),
            ("idempotency_keys", "DELETE"),
            ("allocations", "DELETE"),
            ("notifications", "DELETE"),
            ("resource_pools", "UPDATE"),
        ):
            assert not db.execute(
                "SELECT has_table_privilege(%s,%s)", (table, perm)
            ).fetchone()[0]
        assert db.execute("SELECT has_table_privilege('events','DELETE')").fetchone()[0]
        assert db.execute(
            "SELECT has_column_privilege(current_user,'allocations','units','UPDATE')"
        ).fetchone()[0]
        for table, column in (
            ("notifications", "status"),
            ("notifications", "updated_at"),
            ("allocations", "status"),
            ("allocations", "released_at"),
            ("incidents", "status"),
        ):
            assert db.execute(
                "SELECT has_column_privilege(current_user,%s,%s,'UPDATE')",
                (table, column),
            ).fetchone()[0]


def test_upgrade_from_0001_preserves_data(upgrade_url):
    root = Path(__file__).parents[1]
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
            "0002",
        )
        row = db.execute(
            """SELECT k.route,k.key,k.response_json,s.ordinary_commands,
               s.version,
               i.status FROM idempotency_keys k JOIN demo_sessions s ON s.id=k.session_id
               JOIN incidents i ON i.session_id=s.id"""
        ).fetchone()
        assert row == (
            "/api/v1/incidents",
            "legacy",
            {"data": {"legacy": True}},
            500,
            750,
            "classified",
        )
        assert db.execute(
            """SELECT character_maximum_length FROM information_schema.columns
               WHERE table_name='idempotency_keys' AND column_name='route'"""
        ).fetchone() == (256,)


def test_ready_and_timeouts(app):
    assert app.test_client().get(BASE + "/ready").json["data"]["status"] == "ready"
    with app.app_context(), transaction() as db:
        for setting, value in (
            ("statement_timeout", "3s"),
            ("lock_timeout", "1500ms"),
            ("idle_in_transaction_session_timeout", "3s"),
        ):
            assert db.exec_driver_sql(f"SHOW {setting}").scalar_one() == value
    app.config["DATABASE_URL"] = (
        "host=127.0.0.1 port=1 dbname=rescuenet_test connect_timeout=1"
    )
    assert app.test_client().get(BASE + "/ready").status_code == 503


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


def test_secure_creation_and_replay(app):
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
    assert "Secure" in response.headers["Set-Cookie"]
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
        r["reachability"] == "unknown" and r["available"] == r["capacity"] for r in rows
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
