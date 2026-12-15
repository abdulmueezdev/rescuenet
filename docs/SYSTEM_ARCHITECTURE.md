# System architecture | v1.0

## Decision: three planes, one coherent project

```mermaid
flowchart TB
  subgraph PT[Packet Tracer - local, isolated]
    H[Hospital] --- C[CentralSwitch / CentralRouter]
    P[Police] --- C
    F[Fire] --- C
    R[Rescue] --- C
    H --- P
    F --- R
    C --- S[DNS / HTTP / FTP / Email]
    C --- I[Simulated ISP]
  end
  PT -. sanitized versioned snapshot + separately recorded test evidence .-> DATA[Topology JSON]
  UI[React / TypeScript on Vercel] <-->|HTTPS / JSON| API[Flask API on Vercel]
  API --> DATA
  API --> ENGINE[Dispatch + educational network model]
  API --> DB[(PostgreSQL / Neon)]
  ENGINE --> API
```

This is a modular monolith, not microservices. Packet Tracer runs separately and is the authority for real lab behavior. The sanitized `network/topology.snapshot.json` is the starting input for the web model. A hosted browser cannot be assumed to reach an internal Packet Tracer server. Cisco documents IPC/ExApps as an extension mechanism, but live bridge capability and permission are not proven. P0 uses the snapshot, never a fake socket or live monitor. No upload endpoint for raw `.pkt`, no router CLI exposed publicly. A future local bridge is a gated spike, not a dependency.

## Stack and rationale
| Component | Selection | Reason / guardrail |
|---|---|---|
| Client | React, TypeScript strict, Vite | Fast SPA build; route-level splitting; frontend on Vercel |
| Router | React Router | Deep links; SPA fallback preserving API routing |
| Styling | Tailwind CSS, CSS variables, one accessible headless primitive library | Reuse design tokens; no duplicate component systems |
| Graph | React Flow (`@xyflow/react`) + SVG | 33 packet devices and link selection; separate topology data from positions |
| Motion | CSS + Motion (`motion/react`) only as needed | Compositor-friendly; no mandatory 3D renderer |
| Charts | Native SVG or small chart dependency after spike | Honest data; accessible table equivalents |
| Fetch/cache | TanStack Query | Retry, invalidation, query keys scoped by session |
| API | Python 3.12+ Flask app factory, JSON schemas/validation | Team requirement, straightforward modular domain services |
| DB | PostgreSQL, Neon | Durable multi-user state; local Postgres parity; SQLAlchemy and Alembic |
| DB driver | psycopg 3 | Pooled runtime DSN, direct migration DSN |
| Hosting | Two Vercel projects from one repo | Separate Vite and Flask detection, preview links, API proxy or strict CORS |
| Verification | pytest + Vitest + Playwright, optional Reticle | Unit, transactional integration, E2E, live proof |
| Source control | GitHub + CI + Graphify | PR reviews and traceability |

Lock tested versions in package lock + Python lock/requirements; document Node LTS and Python version in M00. Don't claim latest or free forever. Use managed services only after checking account quota and required region; no paid purchase by default.

## Backend and frontend boundaries
`api` (`sessions.py`, `incidents.py`, `network.py`, `analytics.py`) handles request auth, origin/CSRF validation, idempotency, quotas, errors, SQL analytics aggregations and serialization. `domain` (`domain.py`) owns emergency classification, incident state machines and seeded scenarios. `network_model.py` provides the pure stdlib physical graph, OSPF Area 0 logical graph, deterministic Dijkstra traces, `SERVER-ACCESS` ACL model and department reachability derivation from the validated immutable snapshot (`topology.py`). `incidents.py` invokes `trace_packet()` directly under session/incident locks for modeled notification delivery, retries (max 5 attempts), return-path acknowledgments and current-reachability-gated allocation. `db.py` owns PostgreSQL connections and transaction boundaries (`REPEATABLE READ, READ ONLY` for traces and read-only queries). `web` organizes `apps/web/src/` (`app/`, `components/`, `lib/`, `features/{home,session,incidents,departments,network,labs,analytics,simulation}`) around one typed 22-operation client and in-memory CSRF / sticky idempotency ledger (`SessionContext`), scoping all TanStack Query caches to `session.id`, refreshing authoritative backend state rather than predicting resources or Dijkstra routes in TypeScript. No client-side secrets, `localStorage` persistence, or shared global mutable state.

## Network playback

`network.py` reads session revision and disabled links in one repeatable-read, read-only transaction. `labs.py` builds bounded teaching steps from the same snapshot and routing functions used by dispatch. No new database objects, writes or workers. `Diagram` renders canonical device positions and ordered physical links. `Player` schedules presentation and accepts both lessons and adapted network traces. Only explicit link controls change the topology.

Compare the request, snapshot digest, overlay revision and data freshness before playback. A changed overlay pauses a historical result and requires recalculation. Session replacement and reset remount scoped views. Cross-tab messages invalidate local state. Recorded dispatch and acknowledgment decisions keep their original revision. Retryable M04 commands retain their original intent in memory until resolved or the document is discarded. A confirmed write followed by failed refresh offers a read retry.

## Repo layout (proposed)
```text
rescuenet/
  AGENTS.md  AImemory.md  PRD.md  DESIGN.md  README.md
  docs/  tasks/  network/topology.snapshot.json
  apps/
    web/                 # Vite, React, TS; package.json, lockfile
      src/{routes,components,features,lib,styles}/
      public/            # original assets, not raw Packet Tracer or paid skills
      tests/
    api/                 # Flask pyproject/requirements, entrypoint index.py or app.py
      rescuenet/{api,domain,repositories,topology,simulation,analytics}/
      migrations/ tests/ data/topology.snapshot.json
  scripts/               # validated snapshot sync, CI helpers, demo seed
  .github/workflows/
  .gitignore .env.example
```
The canonical JSON lives under `network/`. Use a scripted checked copy into the API project at build time or commit generated copy with CI equality check (Vercel project root constraints). Do not manually maintain two snapshots. M00 chooses one documented packaging method and verifies it on preview.

## Request flow
1. Browser starts isolated anonymous demo session, server issues high-entropy opaque cookie or same-origin proxy token. Session ownership is verified per request; do not put bearer in URL or localStorage.
2. Valid incident request and idempotency key → transaction → classification + event + department notification rows → response.
3. M03-B dispatch attempts modeled ICMP proxy delivery (`HTTP -> <DeptEndpoint>`) for pending notifications, persisting `path_trace` and `attempt_count` without allocating yet; operator acknowledges delivered notifications (validated on reverse return path `<DeptEndpoint> -> HTTP`) and retries blocked/unreachable notifications (`<= 5` attempts); subsequent dispatch locks session and pools in sorted order, gates new allocation on current reachability (`current_network_unreachable`), records partial/full allocations or shortages, and `GET /api/v1/analytics` exposes SQL-aggregated cohort + current-state metrics. UI refreshes.
4. Browser polls only while visible (target 5s for command center, disable when hidden); no always-running jobs, shared process state or WebSocket assumption. Manual step is persisted and bounded. Cold start may increase latency; UI handles retries.

## Data flow and security
Same-origin `/api/v1/*` proxy recommended via Vercel rewrite/dev Vite proxy after M00 smoke test; preserve cookies/headers and don't let SPA fallback swallow API. If separate-origin fallback, exact origin allowlist and credentials/CSRF handling, not `*`. Secure HttpOnly SameSite=Lax cookie; CSRF nonce or origin + custom request header on mutation, strict JSON content type; preview environment isolated. Session expires, reset scoped to session, rate and storage limits. Use parameterized SQL and DB row constraints. API DB credentials server-only; migrations use elevated separate secret. Do not send real data or execute network probes. Log request ID, event IDs and timing, not secrets, incident free text or identifiers beyond synthetic IDs. Auth and capacity invariants tested under concurrency.

## ADR summary
ADR-01 keep Flask (assignment). ADR-02 hosted replica not live telemetry (runtime separation). ADR-03 Postgres not writable local SQLite on serverless (durability/concurrency). ADR-04 separate Vercel projects (framework fit). ADR-05 deterministic manual simulation (reproducibility). ADR-06 2D first, original illustrative motion second (accessible/performance). ADR-07 anonymous isolated sessions (public demo abuse boundary). ADR-08 existing topology preserved, only evidence-based corrections. All major changes require an ADR and CTO review.
