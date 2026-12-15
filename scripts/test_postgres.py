"""Start a disposable PostgreSQL service for tests. Never use a caller-supplied DSN."""

import os
import secrets
import subprocess
import sys
import time
from pathlib import Path
from uuid import uuid4

import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "apps/api"
IMAGE = (
    "postgres@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d"
)


def docker(*args, **kwargs):
    return subprocess.check_output(
        ["docker", "--host", "unix:///var/run/docker.sock", *args], text=True, **kwargs
    ).strip()


def provision(container, password, *, browser=False):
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
        db.execute("CREATE DATABASE rescuenet_empty_test OWNER rescuenet_migrate")
        empty_owner = make_conninfo(
            roles["rescuenet_migrate"], dbname="rescuenet_empty_test"
        )
        with psycopg.connect(empty_owner, autocommit=True) as empty_db:
            empty_db.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
            empty_db.execute("GRANT USAGE ON SCHEMA public TO rescuenet_runtime")
        db.execute(
            "GRANT CONNECT ON DATABASE rescuenet_empty_test TO rescuenet_runtime"
        )
        db.execute("CREATE DATABASE rescuenet_upgrade_test OWNER rescuenet_migrate")
        upgrade_owner = make_conninfo(
            roles["rescuenet_migrate"], dbname="rescuenet_upgrade_test"
        )
        with psycopg.connect(upgrade_owner, autocommit=True) as upgrade:
            upgrade.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
            upgrade.execute("GRANT CREATE, USAGE ON SCHEMA public TO rescuenet_migrate")
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "0001"],
            cwd=API,
            env={**os.environ, "MIGRATION_DATABASE_URL": upgrade_owner},
            check=True,
        )
        with psycopg.connect(upgrade_owner, autocommit=True) as upgrade:
            session = upgrade.execute(
                """INSERT INTO demo_sessions(token_hash,seed,expires_at)
                   VALUES(%s,42,now()+interval '1 day') RETURNING id""",
                (secrets.token_bytes(32),),
            ).fetchone()[0]
            upgrade.execute(
                """INSERT INTO resource_pools(session_id,department_id,resource_kind,capacity)
                   VALUES(%s,'fire','fire_engine',3)""",
                (session,),
            )
            incident = uuid4()
            upgrade.execute(
                "UPDATE demo_sessions SET version=750 WHERE id=%s", (session,)
            )
            upgrade.execute(
                """INSERT INTO incidents(id,session_id,type,site,affected_count,immediate_danger,
                   hazard_active,infrastructure_blocked,severity,score,score_breakdown,status,reported_sim_s)
                   VALUES(%s,%s,'fire','fire',6,true,true,false,'critical',9,%s,'classified',0)""",
                (incident, session, Jsonb([{"reason": "fire", "points": 2}])),
            )
            upgrade.execute(
                """INSERT INTO notifications(session_id,incident_id,department_id,required_resources)
                   VALUES(%s,%s,'fire',%s)""",
                (session, incident, Jsonb({"fire_engine": 2})),
            )
            upgrade.execute(
                """INSERT INTO idempotency_keys(session_id,route,key,request_hash,status_code,response_json,expires_at)
                   VALUES(%s,'/api/v1/incidents','legacy',%s,201,%s,now()+interval '1 day')""",
                (session, secrets.token_bytes(32), Jsonb({"data": {"legacy": True}})),
            )
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=API,
            env={**os.environ, "MIGRATION_DATABASE_URL": roles["rescuenet_migrate"]},
            check=True,
        )
        db.execute((API / "migrations/grants.sql").read_text())
        db.execute(
            "GRANT CONNECT ON DATABASE rescuenet_upgrade_test TO rescuenet_runtime"
        )
    if browser:
        # Fast runners can exhaust the shared issuance window before Playwright starts.
        with psycopg.connect(
            make_conninfo(admin, dbname="postgres"), autocommit=True
        ) as db:
            db.execute("CREATE DATABASE rescuenet_browser_test TEMPLATE rescuenet_test")
        roles["browser"] = make_conninfo(
            roles["rescuenet_runtime"], dbname="rescuenet_browser_test"
        )
    roles["upgrade_owner"] = upgrade_owner
    roles["upgrade_runtime"] = make_conninfo(
        roles["rescuenet_runtime"], dbname="rescuenet_upgrade_test"
    )
    roles["empty_runtime"] = make_conninfo(
        roles["rescuenet_runtime"], dbname="rescuenet_empty_test"
    )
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
        full_run = not sys.argv[1:]
        roles = provision(container, password, browser=full_run)
        env = {**os.environ, "RESCUENET_TEST_URL": roles["rescuenet_runtime"]}
        subprocess.run(
            [sys.executable, "-m", "pytest", "-q", *sys.argv[1:]],
            cwd=API,
            env={
                **env,
                "RESCUENET_TEST_OWNER": roles["rescuenet_migrate"],
                "RESCUENET_UPGRADE_OWNER": roles["upgrade_owner"],
                "RESCUENET_UPGRADE_URL": roles["upgrade_runtime"],
                "RESCUENET_EMPTY_URL": roles["empty_runtime"],
            },
            check=True,
        )
        if full_run:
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
                env={**env, "RESCUENET_TEST_URL": roles["browser"]},
                check=True,
            )
    finally:
        docker("rm", "-fv", container)


if __name__ == "__main__":
    main()
