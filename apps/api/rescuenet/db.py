from contextlib import contextmanager
from time import monotonic

import psycopg
from flask import current_app
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

OPTIONS = (
    "-c timezone=UTC -c statement_timeout=3000 -c lock_timeout=1500 "
    "-c idle_in_transaction_session_timeout=3000"
)


def engine():
    return create_engine(
        "postgresql+psycopg://",
        creator=lambda: psycopg.connect(
            current_app.config["DATABASE_URL"], connect_timeout=3, options=OPTIONS
        ),
        poolclass=NullPool,
        hide_parameters=True,
    )


@contextmanager
def transaction():
    with current_app.extensions["database"].begin() as conn:
        deadline = monotonic() + 8
        yield conn
        # PostgreSQL 16 lacks transaction_timeout. Late commands must roll back.
        if monotonic() >= deadline:
            raise psycopg.OperationalError("Transaction deadline exceeded")


def run(conn, query, **params):
    return conn.execute(text(query), params).mappings()
