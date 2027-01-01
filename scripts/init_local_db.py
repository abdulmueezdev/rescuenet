"""Initialize a dedicated local PostgreSQL database for RescueNet.

Idempotently ensures least-privilege migration and runtime roles exist, runs
Alembic migrations through head (0004), and applies runtime grants.
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "apps/api"


def wait_for_db(conninfo: str, attempts: int = 40) -> psycopg.Connection:
    for _ in range(attempts):
        try:
            return psycopg.connect(conninfo, autocommit=True)
        except psycopg.OperationalError as exc:
            if (
                exc.sqlstate == "28P01"
                or "password authentication failed" in str(exc).lower()
            ):
                raise RuntimeError(
                    "Credentials do not match the existing database container. "
                    "See docs/USER_GUIDE.md — Launcher recovery."
                ) from None
            time.sleep(0.5)
    raise RuntimeError("Local PostgreSQL did not become ready in time.")


def ensure_role(conn: psycopg.Connection, name: str, password: str) -> None:
    row = conn.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (name,)).fetchone()
    if not row:
        conn.execute(
            sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                sql.Identifier(name), sql.Literal(password)
            )
        )


def main() -> None:
    mode = os.environ.get("RESCUENET_DB_MODE", "docker")
    if mode == "external":
        migration_dsn = os.environ.get("MIGRATION_DATABASE_URL", "").strip()
        if not migration_dsn:
            raise SystemExit("MIGRATION_DATABASE_URL is required in external mode.")
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=API,
            env={**os.environ, "MIGRATION_DATABASE_URL": migration_dsn},
            check=True,
        )
        with psycopg.connect(migration_dsn, autocommit=True) as conn:
            conn.execute((API / "migrations/grants.sql").read_text(encoding="utf-8"))
        print("External PostgreSQL migrated to head and runtime grants applied.")
        return

    host = os.environ.get("RESCUENET_DB_HOST", "127.0.0.1")
    port = int(os.environ.get("RESCUENET_DB_PORT", "5439"))
    dbname = os.environ.get("RESCUENET_DB_NAME", "rescuenet_local")
    admin_user = os.environ.get("RESCUENET_DB_ADMIN_USER", "postgres")
    admin_password = os.environ["RESCUENET_DB_ADMIN_PASSWORD"]
    migrate_password = os.environ["RESCUENET_DB_MIGRATE_PASSWORD"]
    runtime_password = os.environ["RESCUENET_DB_RUNTIME_PASSWORD"]

    admin_dsn = make_conninfo(
        host=host,
        port=port,
        user=admin_user,
        password=admin_password,
        dbname=dbname,
        connect_timeout=3,
    )
    with wait_for_db(admin_dsn) as conn:
        ensure_role(conn, "rescuenet_migrate", migrate_password)
        ensure_role(conn, "rescuenet_runtime", runtime_password)
        conn.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
        conn.execute("GRANT CREATE, USAGE ON SCHEMA public TO rescuenet_migrate")
        conn.execute("GRANT USAGE ON SCHEMA public TO rescuenet_runtime")
        conn.execute(
            sql.SQL(
                "GRANT CONNECT ON DATABASE {} TO rescuenet_migrate, rescuenet_runtime"
            ).format(sql.Identifier(dbname))
        )

    migrate_dsn = make_conninfo(
        admin_dsn, user="rescuenet_migrate", password=migrate_password
    )
    runtime_dsn = make_conninfo(
        admin_dsn, user="rescuenet_runtime", password=runtime_password
    )
    for dsn in (migrate_dsn, runtime_dsn):
        with wait_for_db(dsn):
            pass
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=API,
        env={**os.environ, "MIGRATION_DATABASE_URL": migrate_dsn},
        check=True,
    )
    with psycopg.connect(migrate_dsn, autocommit=True) as conn:
        conn.execute((API / "migrations/grants.sql").read_text(encoding="utf-8"))
        rev = conn.execute("SELECT version_num FROM public.alembic_version").fetchone()
    print(
        f"Local PostgreSQL ready (db={dbname}, schema={rev[0] if rev else 'unknown'})."
    )


if __name__ == "__main__":
    main()
