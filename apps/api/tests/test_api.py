import json
from pathlib import Path
from unittest.mock import MagicMock, patch
from uuid import UUID

import pytest
from sqlalchemy.exc import SQLAlchemyError

from rescuenet import create_app
from rescuenet.db import EXPECTED_SCHEMA_REVISION
from rescuenet.sessions import TrafficLimiter
from rescuenet.topology import SNAPSHOT, load_snapshot, validate

REPO_ROOT = Path(__file__).resolve().parents[3]
CANONICAL = REPO_ROOT / "network/topology.snapshot.json"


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


def _mock_ready_conn(*, select_one=1, regclass="alembic_version", revisions=None):
    revs = [EXPECTED_SCHEMA_REVISION] if revisions is None else revisions
    conn = MagicMock()
    r_select = MagicMock()
    r_select.scalar_one.return_value = select_one
    r_reg = MagicMock()
    r_reg.scalar_one.return_value = regclass
    r_rev = MagicMock()
    r_rev.scalars.return_value.all.return_value = revs
    conn.exec_driver_sql.side_effect = [r_select, r_reg, r_rev]
    return conn


def test_readiness_probe_unit(client):
    client.application.config["DATABASE_URL"] = "test-only"
    with patch("rescuenet.transaction") as connect:
        conn = _mock_ready_conn()
        connect.return_value.__enter__.return_value = conn
        response = client.get("/api/v1/ready")
        assert [c.args[0] for c in conn.exec_driver_sql.call_args_list] == [
            "SELECT 1",
            "SELECT to_regclass('public.alembic_version')",
            "SELECT version_num FROM alembic_version",
        ]
        assert response.status_code == 200
        assert response.json["data"]["status"] == "ready"
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert response.headers["Referrer-Policy"] == "no-referrer"
        assert response.cache_control.no_store


@pytest.mark.parametrize(
    "regclass,revisions",
    [
        (None, []),
        ("alembic_version", []),
        ("alembic_version", ["0003"]),
        ("alembic_version", ["0003", EXPECTED_SCHEMA_REVISION]),
    ],
)
def test_readiness_rejects_missing_or_incompatible_schema_unit(
    monkeypatch, regclass, revisions
):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    app = create_app()
    app.config["DATABASE_URL"] = "test-only"
    client = app.test_client()
    with patch("rescuenet.transaction") as connect:
        conn = _mock_ready_conn(regclass=regclass, revisions=revisions)
        connect.return_value.__enter__.return_value = conn
        response = client.get("/api/v1/ready")
    assert response.status_code == 503
    assert response.json["error"]["code"] == "schema_not_ready"
    assert client.get("/api/v1/health").status_code == 200


def test_readiness_catches_schema_query_error_unit(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    app = create_app()
    app.config["DATABASE_URL"] = "test-only"
    client = app.test_client()
    with patch("rescuenet.transaction") as connect:
        conn = MagicMock()
        r_select = MagicMock()
        r_select.scalar_one.return_value = 1
        conn.exec_driver_sql.side_effect = [
            r_select,
            SQLAlchemyError("permission denied"),
        ]
        connect.return_value.__enter__.return_value = conn
        response = client.get("/api/v1/ready")
    assert response.status_code == 503
    assert response.json["error"]["code"] == "schema_not_ready"
    assert b"permission denied" not in response.data


def test_ready_rate_limit_unit(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    app = create_app()
    app.config.update(DATABASE_URL="test-only", READY_RATE_LIMIT=2)
    client = app.test_client()
    with patch("rescuenet.transaction") as connect:
        connect.return_value.__enter__.side_effect = [
            _mock_ready_conn(),
            _mock_ready_conn(),
        ]
        assert client.get("/api/v1/ready").status_code == 200
        assert client.get("/api/v1/ready").status_code == 200
    blocked = client.get("/api/v1/ready")
    assert blocked.status_code == 429
    assert blocked.headers["Retry-After"] == "60"
    assert blocked.json["error"]["code"] == "limit_reached"


def test_traffic_limiter_bounds_bucket_memory():
    limiter = TrafficLimiter(max_buckets=3)
    for idx in range(5):
        assert limiter.allow("ready", f"caller-{idx}", limit=1)
    assert len(limiter._entries) == 3


def test_ready_ignores_spoofed_client_headers(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    app = create_app()
    app.config.update(DATABASE_URL="test-only", READY_RATE_LIMIT=1)
    client = app.test_client()
    with patch("rescuenet.transaction") as connect:
        connect.return_value.__enter__.return_value = _mock_ready_conn()
        assert (
            client.get(
                "/api/v1/ready",
                headers={
                    "X-Real-Ip": "198.51.100.1",
                    "X-Forwarded-For": "198.51.100.2",
                    "x-vercel-forwarded-for": "198.51.100.3",
                },
            ).status_code
            == 200
        )
    # Without VERCEL=1, rotating arbitrary forwarding headers shares remote_addr bucket and skips DB.
    with patch("rescuenet.transaction") as connect:
        blocked = client.get(
            "/api/v1/ready",
            headers={
                "X-Real-Ip": "203.0.113.10",
                "X-Forwarded-For": "203.0.113.11",
                "x-vercel-forwarded-for": "203.0.113.12",
            },
        )
        assert blocked.status_code == 429
        assert connect.call_count == 0

    # With TRUST_VERCEL_FORWARDED=True, X-Real-Ip is still ignored; only x-vercel-forwarded-for isolates callers.
    app.config.update(TRUST_VERCEL_FORWARDED=True)
    app.extensions["traffic_limiter"] = TrafficLimiter()
    with patch("rescuenet.transaction") as connect:
        connect.return_value.__enter__.side_effect = [
            _mock_ready_conn(),
            _mock_ready_conn(),
        ]
        assert (
            client.get(
                "/api/v1/ready",
                headers={
                    "x-vercel-forwarded-for": "198.51.100.20",
                    "X-Real-Ip": "203.0.113.99",
                },
            ).status_code
            == 200
        )
        # Same x-vercel-forwarded-for with different spoofed X-Real-Ip still hits the same bucket.
        assert (
            client.get(
                "/api/v1/ready",
                headers={
                    "x-vercel-forwarded-for": "198.51.100.20",
                    "X-Real-Ip": "203.0.113.100",
                },
            ).status_code
            == 429
        )


def test_pre_db_rejection_skips_database_transactions(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    app = create_app()
    app.config.update(
        DATABASE_URL="test-only",
        ALLOWED_ORIGINS=("http://127.0.0.1:4173",),
        COOKIE_SECURE=False,
    )
    client = app.test_client()
    origin_hdr = {"Origin": "http://127.0.0.1:4173"}
    with patch("rescuenet.sessions.transaction") as tx:
        assert client.get("/api/v1/session").status_code == 401
        client.set_cookie("rescuenet", "bad-cookie", path="/api/v1")
        assert client.get("/api/v1/departments").status_code == 401
        client.set_cookie("rescuenet", "A" * 43, path="/api/v1")
        assert (
            client.post(
                "/api/v1/network/trace",
                json={
                    "source_id": "HTTP",
                    "destination_id": "HOp1",
                    "protocol": "icmp",
                },
                headers={"Origin": "https://evil.invalid", "X-CSRF-Token": "x"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/v1/network/trace",
                json={
                    "source_id": "HTTP",
                    "destination_id": "HOp1",
                    "protocol": "icmp",
                },
                headers={**origin_hdr, "X-CSRF-Token": "wrong"},
            ).status_code
            == 403
        )
        from rescuenet.sessions import csrf

        valid_csrf = csrf("A" * 43)
        assert (
            client.post(
                "/api/v1/incidents",
                data=b"{bad-json",
                content_type="application/json",
                headers={
                    **origin_hdr,
                    "X-CSRF-Token": valid_csrf,
                    "Idempotency-Key": "k1",
                },
            ).status_code
            == 400
        )
        assert (
            client.patch(
                "/api/v1/topology/links/link-26",
                json={"disabled": True, "expected_revision": 0},
                headers={**origin_hdr, "X-CSRF-Token": valid_csrf},
            ).status_code
            == 400
        )
        assert tx.call_count == 0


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


def test_vercel_configs_and_env_example():
    api_cfg = json.loads((REPO_ROOT / "apps/api/vercel.json").read_text())
    assert api_cfg["fluid"] is True
    assert api_cfg["functions"]["app.py"]["maxDuration"] == 15
    assert "migrations/**" in api_cfg["functions"]["app.py"]["excludeFiles"]
    assert "data" not in api_cfg["functions"]["app.py"]["excludeFiles"]

    web_cfg = json.loads((REPO_ROOT / "apps/web/vercel.json").read_text())
    routes = web_cfg["routes"]
    assert routes[0]["src"] == "/api/v1/(.*)"
    assert routes[0]["dest"] == "${RESCUENET_API_URL}/api/v1/$1"
    assert routes[0]["env"] == ["RESCUENET_API_URL"]
    assert routes[0]["transforms"][0]["target"] == {"key": "x-vercel-protection-bypass"}
    assert routes[0]["transforms"][0]["env"] == ["RESCUENET_API_BYPASS_SECRET"]
    assert routes[1] == {"src": "/api(?:/.*)?", "status": 404}
    assert routes[2]["continue"] is True
    assert routes[2]["headers"]["X-Content-Type-Options"] == "nosniff"
    assert routes[2]["headers"]["X-Frame-Options"] == "DENY"
    assert {"handle": "filesystem"} in routes
    assert routes[-1]["dest"] == "/index.html"

    assert (REPO_ROOT / "apps/api/.python-version").read_text().strip() == "3.14"

    env_lines = [
        line.split("=", 1)[0]
        for line in (REPO_ROOT / ".env.example").read_text().splitlines()
        if line and not line.startswith("#")
    ]
    assert env_lines == [
        "DATABASE_URL",
        "MIGRATION_DATABASE_URL",
        "MAINTENANCE_DATABASE_URL",
        "ALLOWED_ORIGINS",
        "COOKIE_SECURE",
        "DEMO_SESSION_TTL_SECONDS",
        "READY_RATE_LIMIT",
        "READ_RATE_LIMIT",
        "TRACE_RATE_LIMIT",
        "AUTH_MISS_LIMIT",
        "RESCUENET_API_URL",
        "RESCUENET_API_BYPASS_SECRET",
    ]
