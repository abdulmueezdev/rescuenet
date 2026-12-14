# Local setup, CI/CD and Vercel deployment

Proposed two-project monorepo. Vercel supports Flask as Python function ([official Flask guide](https://vercel.com/docs/frameworks/backend/flask)); frontend Vite static SPA, Flask backend with native Python runtime, managed PostgreSQL Neon. Validate availability/quota/cost on user accounts; no purchase or project deployment performed in planning. Vercel preview/prod data isolation is required. Keep Packet Tracer local, not uploaded to Vercel.

## Local prerequisites
Git, compatible Packet Tracer, Node LTS supported by chosen Vite (pin `.node-version`), Python >=3.12 (pin `.python-version`), npm or pnpm (choose one, lock), Docker or native local Postgres, approved browsers. Codex creates root setup scripts and `.env.example` without values. Create local Postgres database/least role; `DATABASE_URL` local runtime, `MIGRATION_DATABASE_URL` local migration. API app factory with exported Flask app at supported entrypoint. Backend `python -m flask --app <entry> run` local only; frontend `npm run dev` and Vite dev proxy `/api/v1` to backend. Alembic `upgrade head` with direct DSN then seed, tests. Codex records exact working commands rather than leaving placeholders in final repo.

## Environment variables (names only)
| Name | Where | Purpose |
|---|---|---|
| DATABASE_URL | API server | TLS pooled Neon DSN, least runtime permissions |
| MIGRATION_DATABASE_URL | protected migration job/local | direct Neon DSN, migration role; not frontend |
| APP_SECRET_KEY | API server | random signing/CSRF secret, separate per env |
| ALLOWED_ORIGINS | API server | exact approved origin(s), fallback cross-origin only |
| COOKIE_SECURE | API server | true on HTTPS; false only explicit local dev |
| DEMO_SESSION_TTL_SECONDS | API server | bounded demo lifetime |
| VITE_API_BASE_URL | web build | public relative `/api/v1` recommended; no secret |

Use `.env.example` with blank values; `.env*` ignored except example; do not store or echo token/connection strings, browser session state, credentials in logs/AImemory. User configures Vercel/Neon directly. API uses bounded per-request DB connections or small safe pool; pooled runtime connection, direct migration connection ([Neon pooling](https://neon.com/docs/connect/connection-pooling)). No writable deployed local SQLite, no global session dict, no server-side infinite simulation loop. Run migrations explicitly once, not per request; schema changes backwards-compatible with previous deployed app. Preview DB separate from prod, no copying sensitive data. If no managed DB yet, local integration remains possible; cloud P0 blocked, do not fake deployment.

## GitHub to Vercel path
1. User/Codex confirms exact repo `owner/name` and target branch; initial `main`, feature branches, PRs. Set protections requiring checks/review where supported. Verify Vercel team/project before any writes.
2. Create/link frontend Vercel project root `apps/web`, Vite preset, locked install, build output `dist`. Configure SPA fallback excluding `/api/*` (test direct URL /network). Create/link API Vercel project root `apps/api`, Flask preset, proper entrypoint and packaged canonical snapshot. Use documented `public/` static handling; no raw PT data.
3. Configure frontend same-origin rewrite for `/api/v1/:path*` to exact API deployment/domain; preserve method, body, cookies, errors. Test on paired preview; use isolated staging API or paired preview environment rather than prod. Verify `Set-Cookie` on frontend origin and no Domain attribute pinning API origin. Fallback direct API only after cookie/CORS/CSRF proof (cross-site browser policy may require different auth design; no blanket CORS).
4. Configure runtime env via Vercel UI/approved tools, run migration against matching DB, run `/health`, `/ready`, E2E on preview and inspect logs. CI checks and CTO review precede merge. Git integration preview per branch; production branch deployment protected by required checks/approval. Stage production build if using CI CLI, test, promote exact tested production build (not preview rebuilt with prod env).
5. Release only approved SHA. Record web/API URLs, deployment IDs, commit, DB schema version, CI results, smoke result. On failure rollback both compatible code deployments as needed; DB migration rollback only after data impact review. Verify restoration and record incident. Never run `vercel --prod` from unreviewed branch.

## Deployment smoke
Fresh anonymous session → report synthetic emergency → refresh browser → verify DB persisted → run lab trace → fail/restore modeled link → check cross-session isolation → check console/HTTP logs. Verify SPA deep links, mobile, rate limit/expired cookie, security headers and source label. No fake 200 on backend failure. No secrets in client assets. Use separate public educational demo notice and `noindex` during development; public final metadata only after owner approval.

## Cost and observability
No paid AI services or external maps. Actual hosting limits/pricing depend on plan; verify before provisioning. Track request count, p95 duration, DB errors, cold starts, quota, deployed source SHA. Cap demo traffic and session storage; manual cleanup or approved scheduled bounded cleanup, not an always-on worker. Set retention policy, privacy notice and contact owner. Log request IDs and synthetic IDs, not cookie/secret/full body. Verify Vercel deployment status and logs after release. Reference [Vercel deployments](https://vercel.com/docs/deployments), [Git integration](https://vercel.com/docs/git), [Vercel Flask template](https://vercel.com/templates/python/flask-python-boilerplate).
