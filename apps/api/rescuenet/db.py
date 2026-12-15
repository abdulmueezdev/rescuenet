from contextlib import contextmanager
from time import monotonic

import psycopg
from flask import current_app
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

EXPECTED_SCHEMA_REVISION = "0004"
_TRANSACTION_TIMEOUTS_SQL = (
    "SET LOCAL TIME ZONE 'UTC';"
    "SET LOCAL statement_timeout = 3000;"
    "SET LOCAL lock_timeout = 1500;"
    "SET LOCAL idle_in_transaction_session_timeout = 3000;"
)


def engine():
    return create_engine(
        "postgresql+psycopg://",
        creator=lambda: psycopg.connect(
            current_app.config["DATABASE_URL"],
            connect_timeout=3,
            # Disable server-side prepared statements for transaction-mode poolers (e.g. Neon PgBouncer).
            prepare_threshold=None,
        ),
        poolclass=NullPool,
        hide_parameters=True,
    )


@contextmanager
def transaction(*, read_only=False):
    with current_app.extensions["database"].begin() as conn:
        if read_only:
            conn.exec_driver_sql(
                "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"
            )
        conn.exec_driver_sql(_TRANSACTION_TIMEOUTS_SQL)
        deadline = monotonic() + 8
        yield conn
        # PostgreSQL 16 lacks transaction_timeout. Late commands must roll back.
        if monotonic() >= deadline:
            raise psycopg.OperationalError("Transaction deadline exceeded")


def run(conn, query, **params):
    return conn.execute(text(query), params).mappings()
