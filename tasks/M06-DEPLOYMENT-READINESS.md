# RescueNet M06 — Deployment Readiness, Vercel Preview & Public Release Checklist

Baseline branch: `feat/m05-interactive-network-labs` @ `6f35fc992af958789cc556168c8d50896fafec87`
Active stacked branch: `feat/m06-deployment-readiness`
Draft PR target: `feat/m05-interactive-network-labs` (until M04 PR #6 and M05 PR #7 are merged into `main`).

## M06-A — Deployment Readiness & Preview Verification

### Stage 1 — Capability discovery & configuration audit
- [x] Verify Git/GitHub baseline (`feat/m05-interactive-network-labs`, PR #6, PR #7 open/unmerged) and create `feat/m06-deployment-readiness`.
- [x] Verify Vercel account (`abdulmueezshahid550-7130`), team (`abdulmueezs-projects-99b2e67f` / `Abdulmueez's projects`), plan (`hobby`), and GitHub repository visibility (`abdulmueezdev/rescuenet`).
- [x] Reconcile `.env.example`, `apps/api/openapi.json` (`1.5.0`), and `docs/DEPLOYMENT.md` against actual code (`DATABASE_URL`, `MIGRATION_DATABASE_URL`, `MAINTENANCE_DATABASE_URL`, `ALLOWED_ORIGINS`, `COOKIE_SECURE`, `DEMO_SESSION_TTL_SECONDS`, `READY_RATE_LIMIT`, `READ_RATE_LIMIT`, `TRACE_RATE_LIMIT`, `AUTH_MISS_LIMIT`, `RESCUENET_API_URL`, `RESCUENET_API_BYPASS_SECRET`; remove unused `APP_SECRET_KEY` / `VITE_API_BASE_URL` placeholders).

### Stage 2 — CTO-11: Migration-aware `/api/v1/ready` & runtime grants
- [x] Export explicit `EXPECTED_SCHEMA_REVISION = "0004"` verified in tests against Alembic script heads.
- [x] Update `/api/v1/ready` to verify snapshot integrity, database availability (`SELECT 1`), presence of `alembic_version`, and exact revision match returning controlled `503` without SQL/DSN leaks.
- [x] Keep `/api/v1/health` pure liveness (`200` regardless of DB/schema state).
- [x] Grant minimal `SELECT` only on `alembic_version` to `rescuenet_runtime` in `apps/api/migrations/grants.sql`.
- [x] Add PostgreSQL tests for: fresh DB without schema, older migration (`0001`/`0003`), expected head (`0004`), DB unavailable, missing snapshot, and runtime role privileges.

### Stage 3 — CTO-13: Bounded session cleanup & traffic protection
- [x] Review `apps/api/rescuenet/db.py` for Neon PgBouncer `-pooler` compatibility (transaction-scoped `SET LOCAL` timeouts/UTC, `prepare_threshold=None`, `NullPool`).
- [x] Add migration `0004_session_cleanup.py` defining bounded `SECURITY DEFINER` function `public.cleanup_expired_demo_sessions(batch_limit integer)` (`1..200`, `WHERE expires_at <= now()`, `ORDER BY expires_at ASC, id ASC`, `FOR UPDATE SKIP LOCKED`, `REVOKE ALL FROM PUBLIC`).
- [x] Grant `EXECUTE` on `public.cleanup_expired_demo_sessions(integer)` cleanly without granting table `DELETE` on `demo_sessions`, `notifications`, `allocations`, or `idempotency_keys`.
- [x] Run bounded single-batch cleanup inside `POST /api/v1/sessions` after checking the 60/min creation quota so expired rows never block new sessions while active rows and issuance limits stay intact.
- [x] Add bounded operator/cron maintenance runner `scripts/cleanup_sessions.py` and document Vercel Hobby daily cron vs bounded transactional cleanup.
- [x] Add per-worker sliding-window rate limits (`TrafficLimiter`) for `/api/v1/ready`, authenticated `GET` reads, `POST` read-only trace endpoints (`/network/trace`, `/labs/<lesson>/trace`), and repeated `auth_miss` rejections (`AUTH_MISS_LIMIT`), returning controlled `429` + `Retry-After: 60`, alongside security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`).
- [x] Resolve `CTO-37`: remove spoofable `X-Real-Ip` fallback in `caller_key()`, trust `x-vercel-forwarded-for` only when `VERCEL=1`, run origin/CSRF/`TrafficLimiter`/JSON checks before opening any DB connection, reconcile OpenAPI `429`/`503` schemas (`1.5.0`), and record Vercel Hobby WAF rule (`403 forbidden: seawallConfig` via MCP -> owner Dashboard action).
- [x] Add pytest coverage for cleanup eligibility, active-session preservation, cascading deletes, batch bounds, runtime `DELETE` denial, concurrent cleanup/issuance, 1,000-row storage caps, spoofed header ignoring, pre-DB rejection (`tx.call_count == 0`), and traffic rate limits.

### Stage 4 — Vercel packaging, routing & CI integration
- [x] Add `apps/api/vercel.json` and `apps/api/.python-version` (`3.14` Python Fluid Compute, bounded `maxDuration: 15`, exclude dev/test/migration files while keeping `data/topology.snapshot.json` packaged).
- [x] Add `apps/web/vercel.json` (routes `/api/v1/(.*)` to `${RESCUENET_API_URL}/api/v1/$1` with edge `transforms` setting `x-vercel-protection-bypass` from sensitive `RESCUENET_API_BYPASS_SECRET`, fail-closed `404` on `/api(?:/.*)?`, `handle: filesystem`, SPA fallback to `/index.html` with security headers and `noindex` preview policy preserved).
- [x] Keep frontend API calls strictly relative (`/api/v1`) and origin-safe; add tests validating Vercel configs, `.python-version`, and `.env.example`.
- [x] Update `.github/workflows/foundation.yml` trigger branches so stacked PR CI runs automatically and update test coverage.

### Stage 5 — Hosted Neon PostgreSQL & Vercel Preview (CTO-07, CTO-38)
- [x] Check whether owner Neon integration / DSNs exist (`list_integration_configurations` `[]`, `list_connectors` `[]`, no `DATABASE_URL` on `rescuenet-api`) and surface exact owner onboarding steps without requesting secrets in chat.
- [ ] Run Alembic `upgrade head` (`0004`) + `migrations/grants.sql` on isolated preview Neon DB (blocked on owner Neon provisioning).
- [x] Provision/configure `rescuenet-api` (`prj_h4Qarqp53ub5m8dSgbEeBQfVrbNo`) and `rescuenet-web` (`prj_SrJCjABIXHRAOFQ9M7A6NINvvVAh`) Vercel projects on preview with isolated preview env vars (`ALLOWED_ORIGINS`, `COOKIE_SECURE=true`, `RESCUENET_API_URL`, `RESCUENET_API_BYPASS_SECRET`, `ssoProtection: "all"`, `target: null`, `CTO-38` mitigated).
- [ ] Add sensitive preview `DATABASE_URL` on `rescuenet-api`, verify `SET LOCAL` on Neon `-pooler`, and redeploy `rescuenet-api` preview for `/api/v1/ready` HTTP `200` (blocked on owner Neon provisioning).
- [ ] Execute complete M06-A-R1 22-step hosted smoke journey against real preview URL and save screenshots in `docs/evidence/m06/` (blocked on Neon `DATABASE_URL`; live preview shell/proxy/readiness-503 verified at `1323398` and re-verified after push).

### Stage 6 — Documentation, Graphify & Full Regression
- [x] Create `docs/M06.md` and update `AImemory.md`, `docs/DEPLOYMENT.md`, `docs/CTO_ISSUES.md`, `docs/ROADMAP.md`, `docs/TEST_PLAN.md`, `docs/CREATIVE_SKILL_REGISTRY.md`, and `tasks/M06-DEPLOYMENT-READINESS.md`.
- [x] Refresh Graphify (`graphify update . --no-cluster`) cleanly with zero secret/PII leakage (`1,036` nodes, `2,729` edges, `247` manifest keys).
- [x] Verify Packet Tracer SHA-256 and snapshot byte equality, Ruff lint/format, `pip check`, Vite build/lint/typecheck/Vitest/`npm audit`, Playwright + axe, `scripts/test_postgres.py` (`161` API pytest + `14` DB Playwright), and `git diff --check`.
- [ ] Push `feat/m06-deployment-readiness` updates to existing stacked draft PR #8, verify Vercel preview deployments (`target: null`) + CI, and return `RESCUENET — M06-A-R1 DEPLOYMENT HANDOFF`.

## M06-B — Public Release & Post-Deployment Verification (Pending CTO Integration)
- [ ] Reconcile branch with accepted `main` after PR #6, PR #7, and PR #8 are reviewed and merged.
- [ ] Provision isolated production Neon DB, run `alembic upgrade head` + `grants.sql`.
- [ ] Stage paired production `rescuenet-api` and `rescuenet-web` builds with production env vars (`COOKIE_SECURE=true`, exact HTTPS `ALLOWED_ORIGINS`, `RESCUENET_API_URL`).
- [ ] Remove preview `noindex` / confirm final public metadata upon owner release authorization and verify public unauthenticated access end-to-end.
