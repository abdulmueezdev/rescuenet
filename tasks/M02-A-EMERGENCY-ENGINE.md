# M02-A · Persistence, isolated sessions and classification

The owner merged the approved M00 head in PR 1. Base c7a41557c74d8bb725b7b01074b16801eee0e7d4. Stop at a reviewable feature PR. M01 is deferred until a compatible Packet Tracer host is available.

## Acceptance

- A01, A02, partial A03 and A06, SEC-01 and SEC-02. Retain the M00 frontend, application factory and pinned snapshot. No dispatch, acknowledgment, allocation, transitions, routing changes, external alerts, paid infrastructure or release.
- Explicit Alembic migration for the nine tables in the [data contract](../docs/API_AND_DATA.md). PostgreSQL owns state. Require session-scoped foreign keys, capacity and quantity constraints, ordered append-only events, expiry, UTC timestamps and transaction safety.
- Preserve health, readiness and topology. Implement sessions, current session, own reset, departments, incident create/list/generate/detail and events under /api/v1. Enforce scoped queries, pagination, limits, opaque hashed credentials, secure cookies, exact origins, CSRF, versions and concurrency-safe idempotency.
- Apply the [fictional training rules](../docs/SIMULATION_SPEC.md) exactly. Test types, flags, all count boundaries and severity bands, score reasons, demand quantities and four reproducible templates. Create the report, pending notifications, reported and classified events and retry receipt in one transaction. Reachability stays unknown.
- CTO-01 through CTO-04 require fresh browser servers, real database readiness, bounded database operations and schema checks on every route. CTO-08 records M00 acceptance in memory.
- Verify a clean Docker PostgreSQL migration locally and in GitHub Actions with separate roles. Cover expiry, two clients, origin and CSRF rejection, restart persistence, reset, concurrency, rollback, key conflicts, limits, malformed inputs and readiness failures. Repeat snapshot, frontend, Playwright and axe checks. Record exact evidence and limitations for CTO review.
