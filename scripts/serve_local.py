"""Serve the compiled RescueNet frontend and Flask API from one loopback origin.

Intended for local evaluation and university demonstrations only.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from flask import jsonify, send_from_directory
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parents[1]
API_DIR = ROOT / "apps/api"
DIST_DIR = ROOT / "apps/web/dist"

if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))


def build_combined_app():
    if not (DIST_DIR / "index.html").is_file():
        raise RuntimeError(
            f"Compiled frontend not found at {DIST_DIR}. Run 'npm run build --prefix apps/web' first."
        )
    from rescuenet import create_app

    app = create_app()
    # Cookies span ports. Keep the combined launcher separate from Vite development.
    app.config["DEMO_COOKIE_NAME"] = "rescuenet_acceptance"

    @app.route("/", defaults={"asset_path": ""})
    @app.route("/<path:asset_path>")
    def serve_spa(asset_path: str):
        if asset_path == "api" or asset_path.startswith("api/"):
            return (
                jsonify(
                    {
                        "error": {
                            "code": "not_found",
                            "message": "API endpoint not found.",
                        }
                    }
                ),
                404,
            )
        candidate = (DIST_DIR / asset_path).resolve()
        try:
            candidate.relative_to(DIST_DIR.resolve())
        except ValueError:
            return send_from_directory(DIST_DIR, "index.html")
        if asset_path and candidate.is_file():
            return send_from_directory(DIST_DIR, asset_path)
        return send_from_directory(DIST_DIR, "index.html")

    return app


def main() -> None:
    host = os.environ.get("RESCUENET_HOST", "127.0.0.1")
    port = int(os.environ.get("RESCUENET_PORT", "8080"))
    app = build_combined_app()
    server = make_server(host, port, app, threaded=True)
    print(f"RescueNet local server listening on http://{host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
