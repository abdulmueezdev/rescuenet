import os
from uuid import uuid4

import psycopg
from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

from .topology import SNAPSHOT, load_snapshot


def create_app(snapshot_path=SNAPSHOT):
    app = Flask(__name__, static_folder=None)
    app.config["DATABASE_URL"] = os.getenv("DATABASE_URL")
    try:
        snapshot = load_snapshot(snapshot_path)
    except OSError, ValueError, KeyError, TypeError:
        app.logger.error("Saved topology unavailable or invalid")
        snapshot = None

    def success(data, source="service"):
        return jsonify(data=data, meta={"request_id": str(uuid4()), "source": source})

    def error(code, message, status=503):
        return jsonify(
            error={"code": code, "message": message, "fields": {}},
            request_id=str(uuid4()),
        ), status

    @app.errorhandler(HTTPException)
    def http_error(exc):
        response = exc.get_response()
        body, _ = error(f"http_{exc.code}", exc.name, exc.code)
        response.data = body.data
        response.content_type = "application/json"
        return response

    @app.get("/api/v1/health")
    def health():
        return success({"status": "ok"})

    @app.get("/api/v1/ready")
    def ready():
        if snapshot is None:
            return error("snapshot_unavailable", "Saved topology unavailable.")
        dsn = app.config["DATABASE_URL"]
        if not dsn:
            return error("database_not_configured", "Database is not configured.")
        try:
            with psycopg.connect(dsn, connect_timeout=3) as conn:
                if conn.execute("SELECT 1").fetchone() == (1,):
                    return success({"status": "ready"})
        except psycopg.Error:
            pass
        return error("database_unavailable", "Database unavailable.")

    @app.get("/api/v1/topology")
    def topology():
        if snapshot is None:
            return error("snapshot_unavailable", "Saved topology unavailable.")
        return success(snapshot, "saved_packet_tracer_snapshot")

    return app
