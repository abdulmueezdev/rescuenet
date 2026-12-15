# RescueNet | Engineering workspace

**Status** M03-B merged. [M04](docs/M04.md), [M05](docs/M05.md), and [M06-A Vercel/Supabase preview verification](docs/M06.md) await ordered CTO review (`PR #6 -> PR #7 -> PR #8`). Native Packet Tracer connectivity remains deferred (`M01`), and public production promotion stays gated behind `M06-B`.
**Purpose:** University Computer Networks project, synthetic emergency response simulator and interactive networking lab. Not a real emergency service.

Start with this file, `AGENTS.md`, `AImemory.md`, and [the issue register](docs/CTO_ISSUES.md). All requirements marked P0 must pass before final submission. The user owns the repository and release; CTO defines requirements and reviews; Codex writes and tests code. The five assigned workstreams are all in scope, not five independent products.

| Document | Authoritative subject |
|---|---|
| [PRD.md](PRD.md) | Scope, user journeys, acceptance criteria |
| [DESIGN.md](DESIGN.md) | RescueNet-specific design and interaction rules |
| [Architecture](docs/SYSTEM_ARCHITECTURE.md) | Boundaries, tech stack, components, repo layout |
| [Network audit](docs/NETWORK_AUDIT.md) | Actual uploaded Packet Tracer inventory and configuration concerns |
| [Network plan](docs/NETWORK_IMPLEMENTATION.md) | IOS verification and corrective workflow |
| [Simulation](docs/SIMULATION_SPEC.md) | Deterministic dispatch, route and protocol teaching models |
| [Data & API](docs/API_AND_DATA.md) | Database schema, endpoint contracts, authorization |
| [Test plan](docs/TEST_PLAN.md) | Requirements-to-tests mapping and pass/fail evidence |
| [Deployment](docs/DEPLOYMENT.md) | Local dev, CI, Vercel, PostgreSQL, release gates |
| [Roadmap](docs/ROADMAP.md) | Phases, owner, dependencies, deliverables |
| [Research](docs/RESEARCH.md) | Reference tools and adoption decisions |
| [Demo](docs/DEMO_AND_VIVA.md) | End-to-end presentation and examiner questions |
| [AGENTS.md](AGENTS.md) | Codex operating contract |
| [AImemory.md](AImemory.md) | Persistent engineering decision/evidence ledger |
| [M00](tasks/M00-FOUNDATION.md) | First bounded assignment for Codex |
| [Topology snapshot](network/topology.snapshot.json) | Sanitized data extracted from supplied .pkt; not live telemetry |

## Run locally

Use Linux, Python 3.14.4, pip 22.3+ with the `--python` option, Node 24.18.0 and npm 11.16.0. From this repository, start Flask in one terminal.

```bash
./scripts/setup.sh
source .venv/bin/activate
cd apps/api
python -m flask --app app run --no-reload
```

In a second terminal, run `cd apps/web && npm run dev -- --host 127.0.0.1 --strictPort`. Open [the web app](http://127.0.0.1:5173/) or [Flask health](http://127.0.0.1:5000/api/v1/health). Vite proxies `/api` to Flask. The network inventory loads the saved snapshot without a database. API online means the process responded to a health request. It says nothing about database or device connectivity.

The landing page and inventory work without a database. Readiness requires the saved snapshot, a successful PostgreSQL `SELECT 1`, and expected Alembic schema revision `0004`. It returns 503 without them. See [M02-A](docs/M02-A.md), [Deployment & Vercel readiness](docs/DEPLOYMENT.md), [OpenAPI contract](apps/api/openapi.json) and [longer-term design](docs/API_AND_DATA.md).

## Verify

Use an authorized local Docker engine with the Unix socket at `/var/run/docker.sock`. Leave 4173 and 5011 free. Each suite starts its own Flask and Vite processes and refuses to reuse an existing server. The browser installation command is only needed if the matching Chromium shell is absent.

```bash
source .venv/bin/activate
ruff check apps/api scripts
ruff format --check apps/api scripts
cd apps/web
npm audit --audit-level=high
npm run lint
npm run typecheck
npm test
npm run build
./node_modules/.bin/playwright install --only-shell chromium
npm run e2e
cd ../..
python scripts/test_postgres.py
```

The [M00 record](docs/M00.md) links test evidence and describes the security review. The original Packet Tracer file, proposal photo, local guides, generated graph, browser state and credentials stay outside Git. After an approved snapshot revision, review the sanitized diff and provenance, update expected digests and invariants, then run `python3 scripts/sync_snapshot.py` from the root. Commit both identical JSON files together. Restart Flask after changes.

## Evidence language
**Observed** = extracted from supplied file or inspected source. **Proposed** = design decision. **Simulated** = model output, not measurements. **Verified** = a specific runtime test with evidence. Never conflate the four.
