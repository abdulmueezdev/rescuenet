"""Add bounded expired demo session cleanup function."""

from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade():
    op.execute("""
    CREATE OR REPLACE FUNCTION public.cleanup_expired_demo_sessions(
        batch_limit integer DEFAULT 100
    ) RETURNS integer
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_catalog, public
    AS $$
    DECLARE
        deleted_count integer;
    BEGIN
        IF batch_limit IS NULL OR batch_limit < 1 OR batch_limit > 200 THEN
            RAISE EXCEPTION 'batch_limit must be between 1 and 200'
                USING ERRCODE = '22023';
        END IF;

        WITH victims AS (
            SELECT id
            FROM public.demo_sessions
            WHERE expires_at <= now()
            ORDER BY expires_at ASC, id ASC
            LIMIT batch_limit
            FOR UPDATE SKIP LOCKED
        ),
        deleted AS (
            DELETE FROM public.demo_sessions AS d
            USING victims AS v
            WHERE d.id = v.id
            RETURNING d.id
        )
        SELECT count(*)::integer INTO deleted_count FROM deleted;

        RETURN deleted_count;
    END;
    $$;

    REVOKE ALL ON FUNCTION public.cleanup_expired_demo_sessions(integer) FROM PUBLIC;
    """)


def downgrade():
    op.execute("""
    DROP FUNCTION IF EXISTS public.cleanup_expired_demo_sessions(integer);
    """)
