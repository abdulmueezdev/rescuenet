"""Bound notification delivery attempts, path traces and acknowledgment return traces."""

from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade():
    op.execute("""
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_attempt_limit CHECK (attempt_count BETWEEN 0 AND 5),
      ADD CONSTRAINT notifications_path_trace_bound CHECK (
        path_trace IS NULL
        OR (jsonb_typeof(path_trace) = 'object' AND octet_length(path_trace::text) <= 8192)
      ),
      ADD COLUMN ack_trace jsonb CHECK (
        ack_trace IS NULL
        OR (jsonb_typeof(ack_trace) = 'object' AND octet_length(ack_trace::text) <= 4096)
      );
    """)


def downgrade():
    op.execute("""
    ALTER TABLE notifications
      DROP CONSTRAINT notifications_path_trace_bound,
      DROP CONSTRAINT notifications_attempt_limit,
      DROP COLUMN ack_trace;
    """)
