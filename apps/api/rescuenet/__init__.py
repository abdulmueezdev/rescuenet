import os
from uuid import uuid4

import psycopg
from flask import Flask, jsonify, request
from sqlalchemy.exc import SQLAlchemyError
from werkzeug.exceptions import HTTPException

from .analytics import analytics as analytics_api
from .db import EXPECTED_SCHEMA_REVISION, engine, transaction
from .incidents import incidents as incident_api
from .network import network as network_api
from .network_model import build_physical_graph
from .sessions import Problem, TrafficLimiter, api, require_database, success
from .topology import SNAPSHOT, load_snapshot


def create_app(snapshot_path=SNAPSHOT):
    app = Flask(__name__, static_folder=None)
    app.config.update(
        DATABASE_URL=os.getenv("DATABASE_URL"),
        COOKIE_SECURE=os.getenv("COOKIE_SECURE", "").lower() != "false",
        ALLOWED_ORIGINS=tuple(
            filter(
                None, (v.strip() for v in os.getenv("ALLOWED_ORIGINS", "").split(","))
            )
        ),
        DEMO_SESSION_TTL_SECONDS=int(os.getenv("DEMO_SESSION_TTL_SECONDS") or 86400),
        READY_RATE_LIMIT=int(os.getenv("READY_RATE_LIMIT") or 60),
        READ_RATE_LIMIT=int(os.getenv("READ_RATE_LIMIT") or 300),
        TRACE_RATE_LIMIT=int(os.getenv("TRACE_RATE_LIMIT") or 120),
        MAX_CONTENT_LENGTH=4096,
    )
    if not 1 <= app.config["DEMO_SESSION_TTL_SECONDS"] <= 86400:
        raise ValueError("Invalid session lifetime")
    for key in ("READY_RATE_LIMIT", "READ_RATE_LIMIT", "TRACE_RATE_LIMIT"):
        if not 1 <= app.config[key] <= 10000:
            raise ValueError("Invalid rate limit")
    app.extensions["database"] = engine()
    app.extensions["traffic_limiter"] = TrafficLimiter()
    app.register_blueprint(api)
    app.register_blueprint(incident_api)
    app.register_blueprint(network_api)
    app.register_blueprint(analytics_api)
    try:
        snapshot = load_snapshot(snapshot_path)
    except OSError, ValueError, KeyError, TypeError:
        app.logger.error("Saved topology unavailable or invalid")
        snapshot = None
    app.extensions["snapshot"] = snapshot
    app.extensions["network"] = (
        build_physical_graph(snapshot) if snapshot is not None else None
    )

    @app.before_request
    def query_params():
        if request.args and (
            request.method in ("POST", "PATCH")
            or request.path
            not in (
                "/api/v1/events",
                "/api/v1/incidents",
                "/api/v1/analytics",
            )
        ):
            raise Problem(400, "invalid_query", "Unexpected query parameters.")

    @app.after_request
    def no_store(response):
        response.cache_control.no_store = True
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        if response.status_code == 429:
            response.headers["Retry-After"] = "60"
        return response

    def error(code, message, status=503):
        return jsonify(
            error={"code": code, "message": message, "fields": {}},
            request_id=str(uuid4()),
        ), status

    @app.errorhandler(Problem)
    def problem(exc):
        return error(exc.code, exc.message, exc.status)

    @app.errorhandler(SQLAlchemyError)
    @app.errorhandler(psycopg.Error)
    def db_error(exc):
        return error("database_unavailable", "Database unavailable.")

    @app.errorhandler(HTTPException)
    def http_error(exc):
        response = exc.get_response()
        body, _ = error(f"http_{exc.code}", exc.name, exc.code)
        response.data = body.data
        response.content_type = "application/json"
        return response

    @app.get("/api/v1/health")
    def health():
        return success({"status": "ok"}, "service")

    @app.get("/api/v1/ready")
    def ready():
        forwarded = (
            request.headers.get("x-vercel-forwarded-for")
            or request.headers.get("X-Real-Ip")
            or request.remote_addr
            or "anonymous"
        )
        client_key = forwarded.split(",")[0].strip() or "anonymous"
        if not app.extensions["traffic_limiter"].allow(
            "ready", client_key, app.config["READY_RATE_LIMIT"]
        ):
            return error(
                "limit_reached",
                "Demo limit reached. Wait before trying again.",
                429,
            )
        if snapshot is None:
            return error("snapshot_unavailable", "Saved topology unavailable.")
        require_database()
        with transaction() as conn:
            if conn.exec_driver_sql("SELECT 1").scalar_one() != 1:
                return error("database_unavailable", "Database unavailable.")
            try:
                if (
                    conn.exec_driver_sql(
                        "SELECT to_regclass('public.alembic_version')"
                    ).scalar_one()
                    is None
                ):
                    return error(
                        "schema_not_ready",
                        "Database schema is missing or outdated.",
                    )
                revisions = (
                    conn.exec_driver_sql("SELECT version_num FROM alembic_version")
                    .scalars()
                    .all()
                )
            except SQLAlchemyError, psycopg.Error:
                return error(
                    "schema_not_ready",
                    "Database schema is missing or outdated.",
                )
            if revisions != [EXPECTED_SCHEMA_REVISION]:
                return error(
                    "schema_not_ready",
                    "Database schema is missing or outdated.",
                )
        return success({"status": "ready"}, "service")

    @app.get("/api/v1/topology")
    def topology():
        if snapshot is None:
            return error("snapshot_unavailable", "Saved topology unavailable.")
        return success(snapshot, "saved_packet_tracer_snapshot")

    return app
