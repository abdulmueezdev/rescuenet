import os

import psycopg
from alembic import context
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool

engine = create_engine(
    "postgresql+psycopg://",
    creator=lambda: psycopg.connect(
        os.environ["MIGRATION_DATABASE_URL"], connect_timeout=5
    ),
    poolclass=NullPool,
    hide_parameters=True,
)
with engine.connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        connection.exec_driver_sql("SET LOCAL lock_timeout = '5s'")
        connection.exec_driver_sql("SET LOCAL statement_timeout = '60s'")
        context.run_migrations()
