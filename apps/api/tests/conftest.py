import os
from uuid import uuid4

import psycopg
import pytest
from psycopg.conninfo import conninfo_to_dict

from rescuenet import create_app

ORIGIN = "http://127.0.0.1:4173"
BASE = "/api/v1"


@pytest.fixture(scope="session")
def db_urls():
    urls = []
    for name, role in (
        ("RESCUENET_TEST_URL", "rescuenet_runtime"),
        ("RESCUENET_TEST_OWNER", "rescuenet_migrate"),
    ):
        url = os.getenv(name)
        if not url:
            pytest.fail("Run scripts/test_postgres.py for isolated PostgreSQL tests.")
        cfg = conninfo_to_dict(url)
        if (cfg.get("dbname"), cfg.get("host"), cfg.get("user")) != (
            "rescuenet_test",
            "127.0.0.1",
            role,
        ) or cfg.get("port") in (None, "5432"):
            pytest.fail("Refusing to use a non-test database")
        urls.append(url)
    return urls


@pytest.fixture(scope="session")
def upgrade_url():
    url = os.getenv("RESCUENET_UPGRADE_OWNER")
    if not url:
        pytest.fail(
            "Run scripts/test_postgres.py to provision migration-upgrade coverage."
        )
    cfg = conninfo_to_dict(url)
    if (cfg.get("dbname"), cfg.get("host"), cfg.get("user")) != (
        "rescuenet_upgrade_test",
        "127.0.0.1",
        "rescuenet_migrate",
    ) or cfg.get("port") in (None, "5432"):
        pytest.fail("Refusing to use a non-test upgrade database")
    return url


@pytest.fixture(scope="session")
def upgrade_runtime_url():
    url = os.getenv("RESCUENET_UPGRADE_URL")
    if not url:
        pytest.fail("Run scripts/test_postgres.py to provision upgrade runtime URL.")
    cfg = conninfo_to_dict(url)
    if (cfg.get("dbname"), cfg.get("host"), cfg.get("user")) != (
        "rescuenet_upgrade_test",
        "127.0.0.1",
        "rescuenet_runtime",
    ) or cfg.get("port") in (None, "5432"):
        pytest.fail("Refusing to use a non-test upgrade runtime database")
    return url


@pytest.fixture(scope="session")
def empty_url():
    url = os.getenv("RESCUENET_EMPTY_URL")
    if not url:
        pytest.fail(
            "Run scripts/test_postgres.py to provision empty schema test database."
        )
    cfg = conninfo_to_dict(url)
    if (cfg.get("dbname"), cfg.get("host"), cfg.get("user")) != (
        "rescuenet_empty_test",
        "127.0.0.1",
        "rescuenet_runtime",
    ) or cfg.get("port") in (None, "5432"):
        pytest.fail("Refusing to use a non-test empty database")
    return url


@pytest.fixture
def owner(db_urls):
    with psycopg.connect(db_urls[1], autocommit=True) as db:
        yield db


@pytest.fixture
def app(db_urls):
    instance = create_app()
    instance.config.update(
        TESTING=True,
        DATABASE_URL=db_urls[0],
        ALLOWED_ORIGINS=(ORIGIN,),
        COOKIE_SECURE=False,
    )
    return instance


def headers(csrf="create", key=None, origin=ORIGIN):
    return {
        "Origin": origin,
        "X-CSRF-Token": csrf,
        "Idempotency-Key": key or str(uuid4()),
    }


@pytest.fixture
def start(app):
    def create(seed=42):
        client = app.test_client()
        response = client.post(
            BASE + "/sessions", json={"seed": seed}, headers=headers()
        )
        assert response.status_code == 201, response.json
        return client, response.json["data"]

    return create
