"""Bounded cleanup runner for expired demo sessions using maintenance/migration privileges."""

import argparse
import os
import sys

import psycopg

MAX_BATCH_SIZE = 200
MAX_BATCHES = 100


def cleanup_batches(dsn, *, batch_size=100, max_batches=20):
    if not 1 <= batch_size <= MAX_BATCH_SIZE:
        raise ValueError(f"batch_size must be between 1 and {MAX_BATCH_SIZE}")
    if not 1 <= max_batches <= MAX_BATCHES:
        raise ValueError(f"max_batches must be between 1 and {MAX_BATCHES}")

    total_deleted = 0
    batches_run = 0
    with psycopg.connect(dsn, connect_timeout=5, prepare_threshold=None) as conn:
        for _ in range(max_batches):
            with conn.transaction():
                conn.execute(
                    "SET LOCAL TIME ZONE 'UTC';"
                    "SET LOCAL statement_timeout = 3000;"
                    "SET LOCAL lock_timeout = 1500;"
                )
                deleted = conn.execute(
                    "SELECT public.cleanup_expired_demo_sessions(%s)",
                    (batch_size,),
                ).fetchone()[0]
            batches_run += 1
            total_deleted += deleted
            if deleted < batch_size:
                break
    return batches_run, total_deleted


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Bounded expired RescueNet session cleanup."
    )
    parser.add_argument("--batch-size", type=int, default=100)
    parser.add_argument("--max-batches", type=int, default=20)
    args = parser.parse_args(argv)

    dsn = os.getenv("MAINTENANCE_DATABASE_URL") or os.getenv("MIGRATION_DATABASE_URL")
    if not dsn:
        print(
            "Configure MAINTENANCE_DATABASE_URL or MIGRATION_DATABASE_URL.",
            file=sys.stderr,
        )
        return 2

    try:
        batches_run, total_deleted = cleanup_batches(
            dsn, batch_size=args.batch_size, max_batches=args.max_batches
        )
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    except psycopg.Error:
        print("Database cleanup failed.", file=sys.stderr)
        return 1

    print(
        f"cleanup complete: batches={batches_run} deleted_sessions={total_deleted}",
        flush=True,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
