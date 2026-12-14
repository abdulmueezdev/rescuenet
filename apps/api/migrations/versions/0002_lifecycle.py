"""Bound lifecycle receipts, commands and reset recovery."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.execute("""
    ALTER TABLE idempotency_keys ALTER COLUMN route TYPE varchar(256);
    ALTER TABLE demo_sessions
      ADD COLUMN ordinary_commands integer NOT NULL DEFAULT 0,
      ADD COLUMN reset_count integer NOT NULL DEFAULT 0,
      ADD COLUMN reset_window_start timestamptz NOT NULL DEFAULT now(),
      ADD COLUMN resets_in_window integer NOT NULL DEFAULT 0;
    -- M02-A allowed 120 commands per minute, so older live sessions can exceed
    -- the new lifetime ordinary-command cap. Preserve their version and close
    -- their ordinary lane at the new maximum without failing the upgrade.
    UPDATE demo_sessions SET ordinary_commands=LEAST(version,500);
    ALTER TABLE demo_sessions
      ADD CONSTRAINT ordinary_commands_limit CHECK (ordinary_commands BETWEEN 0 AND 500),
      ADD CONSTRAINT reset_count_limit CHECK (reset_count BETWEEN 0 AND 20),
      ADD CONSTRAINT resets_window_limit CHECK (resets_in_window BETWEEN 0 AND 5);
    """)


def downgrade():
    op.execute("""
    ALTER TABLE demo_sessions
      DROP CONSTRAINT resets_window_limit,
      DROP CONSTRAINT reset_count_limit,
      DROP CONSTRAINT ordinary_commands_limit,
      DROP COLUMN resets_in_window,
      DROP COLUMN reset_window_start,
      DROP COLUMN reset_count,
      DROP COLUMN ordinary_commands;
    ALTER TABLE idempotency_keys ALTER COLUMN route TYPE varchar(80);
    """)
