"""Start a disposable PostgreSQL service for tests. Never use a caller-supplied DSN."""

import os
import secrets
import subprocess
import sys
import time
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "apps/api"
IMAGE = (
    "postgres@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d"
)


def docker(*args, **kwargs):
    return subprocess.check_output(
        ["docker", "--host", "unix:///var/run/docker.sock", *args], text=True, **kwargs
    ).strip()


def provision(container, password):
    port = int(docker("port", container, "5432/tcp").split(":")[-1])
    admin = make_conninfo(
        host="127.0.0.1",
        port=port,
        user="postgres",
        password=password,
        dbname="rescuenet_test",
        connect_timeout=2,
    )
    for _ in range(60):
        try:
            db = psycopg.connect(admin, autocommit=True)
            break
        except psycopg.OperationalError:
            time.sleep(0.5)
    else:
        raise RuntimeError("Disposable PostgreSQL did not become ready")
    with db:
        print(
            "PostgreSQL",
            db.info.server_version,
            "on loopback, new test database",
            flush=True,
        )
        roles = {}
        for role in ("rescuenet_migrate", "rescuenet_runtime"):
            secret = secrets.token_hex(32)
            db.execute(
                sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                    sql.Identifier(role), sql.Literal(secret)
                )
            )
            roles[role] = make_conninfo(admin, user=role, password=secret)
        db.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
        db.execute("GRANT CREATE, USAGE ON SCHEMA public TO rescuenet_migrate")
        assert db.execute("SELECT to_regclass('public.demo_sessions')").fetchone() == (
            None,
        )
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=API,
            env={**os.environ, "MIGRATION_DATABASE_URL": roles["rescuenet_migrate"]},
            check=True,
        )
        db.execute((API / "migrations/grants.sql").read_text())
    return roles


def main():
    # libpq can inherit a service or hostaddr even with an explicit host.
    for name in list(os.environ):
        if name.startswith(
            ("PG", "DATABASE", "MIGRATION", "RESCUENET_", "FLASK_")
        ) or name in {"COOKIE_SECURE", "DEMO_SESSION_TTL_SECONDS", "ALLOWED_ORIGINS"}:
            del os.environ[name]
    password = secrets.token_hex(32)
    container = docker(
        "run",
        "--detach",
        "--rm",
        "--user",
        "postgres",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--read-only",
        "--pids-limit=128",
        "--memory=512m",
        "--tmpfs",
        "/var/lib/postgresql/data:rw,uid=70,gid=70,mode=0700",
        "--tmpfs",
        "/run/postgresql:rw,uid=70,gid=70",
        "--tmpfs",
        "/tmp",
        "--publish",
        "127.0.0.1::5432",
        "--env",
        "POSTGRES_PASSWORD",
        "--env",
        "POSTGRES_DB=rescuenet_test",
        IMAGE,
        env={**os.environ, "POSTGRES_PASSWORD": password},
    )
    try:
        roles = provision(container, password)
        env = {**os.environ, "RESCUENET_TEST_URL": roles["rescuenet_runtime"]}
        subprocess.run(
            [sys.executable, "-m", "pytest", "-q", *sys.argv[1:]],
            cwd=API,
            env={**env, "RESCUENET_TEST_OWNER": roles["rescuenet_migrate"]},
            check=True,
        )
        if not sys.argv[1:]:
            subprocess.run(
                [
                    "npm",
                    "run",
                    "e2e",
                    "--",
                    "--config",
                    "playwright.database.config.ts",
                ],
                cwd=ROOT / "apps/web",
                env=env,
                check=True,
            )
    finally:
        docker("rm", "-fv", container)


if __name__ == "__main__":
    main()
