# Implementation roadmap and ownership

Plan sequentially by dependencies, not arbitrary calendar promises. CTO owns decisions and review; Codex executes code and records evidence; user operates native Packet Tracer where necessary and authorizes hosting/release. All five workstreams are in scope. Each phase is a separate reviewable PR; each meaningful change committed, not one massive final commit. A phase can be split further, but no later phase assumed done.

| Milestone | Workstream / deliverable | Gate and dependency |
|---|---|---|
| M00 | repo & skill discovery, dependency/security audit, docs, Flask + Vite skeleton, snapshot validate, local and preview health | first PR; no overwrite, no unreviewed install, no prod |
| M01 | Members 1–3: native topology verification, fix three PC DHCP, routing/ACL/service/failover tests, evidence and revised snapshot | Deferred on Ubuntu until a compatible native environment is available. All evidence still required. |
| [M02-A](../tasks/M02-A-EMERGENCY-ENGINE.md) | Member 4 · PostgreSQL, migrations, session isolation, deterministic classification, generation, pending notifications, events and idempotency | Approved M00, real PostgreSQL and contract tests |
| [M02-B](../tasks/M02-B-RESOURCE-LIFECYCLE.md) | Member 4 · Incident lifecycle, transactional allocation, explicit shortages, cancellation, release, reset safety and bounded clock | Approved and merged (`PR #3`, `d19a389`); [evidence](M02-B.md) and [CTO-15 repair](../tasks/M02-B-R1-CTO-CORRECTION.md). |
| [M03-A](../tasks/M03-A-NETWORK-SIMULATION.md) | Member 4 · routing model, physical/logical graphs, Dijkstra traces, session-scoped topology overlays, failover and modeled ACL decisions ([CTO repair](../tasks/M03-A-R1-CTO-CORRECTION.md)) | Approved & merged (`PR #4`, `a2d9a4f`); resolves CTO-06, CTO-14, CTO-16..22 & establishes [Creative Registry](CREATIVE_SKILL_REGISTRY.md). |
| [M03-B](../tasks/M03-B-NETWORK-DISPATCH.md) | Member 4 · notification delivery, bounded retries (max 5), return-path acks, reachability-gated allocation, migration `0003` and session-scoped analytics | Approved & merged (`PR #5`, `16239f9`); [M03-B evidence](M03-B.md). |
| [M04](../tasks/M04-COMMAND-CENTER.md) | Member 5 · modular design adaptation, command center, report & dispatch workflows, `/network` overlays, `/analytics` and real-UI Playwright/axe verification | [PR 6](https://github.com/abdulmueezdev/rescuenet/pull/6) awaits review at `7889dc5` with CTO-25/26 repaired. [Evidence](M04.md). |
| [M05](../tasks/M05-INTERACTIVE-NETWORK-LABS.md) | Members 4–5 · network explorer, six lessons, shared player, M05-D desktop completion and mobile regression | Authorized stack on corrected M04 ([PR #7](https://github.com/abdulmueezdev/rescuenet/pull/7)). [M05 evidence](M05.md), [desktop review](M05-DESKTOP-REVIEW.md), and [CTO-25 onward](CTO_ISSUES.md) pending CTO review. |
| [M06](../tasks/M06-DEPLOYMENT-READINESS.md) | Deployment readiness, schema check (`CTO-11`), bounded cleanup & pre-DB protection (`CTO-13`/`CTO-37`), clock/reset concurrency guard (`CTO-39`), Vercel preview (`rescuenet-web` + `rescuenet-api`) and hosted Supabase verification (`CTO-07`) | Stacked [PR #8](https://github.com/abdulmueezdev/rescuenet/pull/8) targeting M05 ([M06 evidence](M06.md)); CI (`49571940982`, `00530d8`), isolated Supabase `rescuenet-preview` (`jnpvopzpqlyatrmzzpjx`, `0004`, RLS/Data API locked), and 25-step live preview Playwright + 9 Axe checks (`docs/evidence/m06/01..17.png`) passed. M06-B production promotion awaits ordered CTO merge (`PR #6 -> PR #7 -> PR #8`). |
| M07 | submission package: clean `.pkt`, report, architecture diagrams, demo/viva, final tagged release and backup | M06, owner acceptance |

## Release checklist
- [ ] Exact source and working `.pkt` hashes + runtime evidence N01–N06.
- [ ] Frontend and backend correct commit, working URLs, persisted state, security and accessibility pass.
- [ ] Every P0 mapped to test ID and proof, open limitations labelled.
- [ ] Docs updated, AImemory current, no secrets or third-party restricted assets, licenses tracked.
- [ ] User approves release; tag `v1.0.0` only after validation; preserve final reproducible snapshot and evidence.

## Scope control
Visual excellence must not postpone network and backend correctness. Optional isometric cutaway/landing illustration after the MVP vertical slice; do not import multiple large animation frameworks. Optional PT IPC spike only after P0. Any requirement change gets a PRD diff, ADR, test impact and explicit CTO/user approval. Risk register: native PT access (high; user runs), data isolation (high; tests), serverless deployment (medium; preview spike), external tool supply chain (high; audit), visual overengineering (medium; 2D first), raw binary credentials (high; private storage), core SPOF (document limitation rather than claim HA). Desktop-only scope (effective V2-M02+): primary target is desktop/laptop viewports (1280–1920px, pointer + keyboard); existing 360/768 overflow and axe tests remain as non-breaking regression guards unless a future milestone re-opens mobile scope.


## Open CTO follow-ups

| Finding | Definition and milestone |
|---|---|
| CTO-05 | Resolved in M04 (`feat/m04-command-center`): refactored `main.tsx` into `app/`, `components/`, `lib/api/`, and feature modules with typed 21-operation client and session-scoped TanStack Query keys. |
| CTO-06 | Resolved in M03-A (`feat/m03-a-network-simulation`): `GET /topology` preserves `saved_packet_tracer_snapshot`; `GET /topology/state` and `POST /network/trace` expose snapshot provenance, model provenance and `topology_revision`. |
| CTO-07 | Verify paired frontend, API and database Vercel deployment during M06. |
| CTO-09 | M02-B canonical, bounded idempotency route identity; migrate without losing M02-A receipts. |
| CTO-10 | M02-B invalidate stale mutation receipts on reset; keep session, event and future topology revisions monotonic. |
| CTO-11 | Add migration-aware readiness before public deployment. |
| CTO-12 | M02-B reserve bounded terminal/release/reset capacity so ordinary quotas cannot strand allocations. |
| CTO-13 | Add bounded expired-session cleanup and public traffic protection before deployment. |
| CTO-14 | Resolved in M03-A (`feat/m03-a-network-simulation`): `scoped()` and `query_params()` enforce auth, origin, CSRF, idempotency, revision, quota and rollback identically on `PATCH` and `POST`. |
| CTO-15 | Resolved in M02-B-R1 (`PR #3`): reset ordinary `writes` counter to 1 on fixed 60-second window rollover atomically under the session row lock. |
| CTO-16 | Resolved in M03-A (`feat/m03-a-network-simulation`): `route_identity()` substitutes non-UUID path parameters and prefixes non-`POST` methods while preserving existing `POST` receipt compatibility. |
| CTO-17 | Resolved in M03-A (`feat/m03-a-network-simulation`): `reset()` clears caller's `topology_overrides`, advances `topology_revision` monotonically, tombstones prior receipts and serializes with `PATCH`. |
| CTO-18 | Resolved in M03-A-R1 (`feat/m03-a-network-simulation`): `scoped()` establishes PostgreSQL `REPEATABLE READ, READ ONLY` before the first session SELECT on trace and read-only GET endpoints. |
| CTO-19 | Resolved in M03-A-R1 (`feat/m03-a-network-simulation`): `route_identity()` validates path params (`^[A-Za-z0-9._-]{1,64}$`), uses literal `re.sub` lambda replacement, and rejects invalid/oversized tokens with `404`. |
| CTO-20 | Resolved in M03-A-R1 (`feat/m03-a-network-simulation`): `SERVER-ACCESS` matches explicit normalized `(transport_protocol, dst_ip, destination_port)` tuples and operations subnets while keeping `PT-07` modes labeled. |
| CTO-21 | Resolved in M03-A-R1 (`feat/m03-a-network-simulation`): Layer 2 switches reject routed IP trace requests (`422`); `ISP <-> Internet` uses `link-32` (`static_default`) without hairpinning; `27x26` pairs verified. |
| CTO-22 | Resolved in M03-A-R1 (`feat/m03-a-network-simulation`): unified `model_provenance` across `/topology/state`, `/network/trace`, OpenAPI and docs. |
| CTO-23 | Resolved in M04 (`feat/m04-command-center`): aligned `apps/api/rescuenet/analytics.py` strict RFC 3339 UTC timestamp validation (`UTC_RFC3339_RE`) with `apps/api/openapi.json` (`1.3.1`), parameter schema checks, and regression tests. |
| CTO-24 | Resolved in M04 (`feat/m04-command-center`): upgraded `apps/web/tests/database.spec.ts` to test real visible UI Journeys A–J with axe WCAG 2.2 AA and 13 seeded screenshots against disposable PostgreSQL + Flask. |

## M06-UX · owner acceptance

[Guided local exercise](../tasks/M06-UX-ACCEPTANCE.md) stacks on PR 8. The [beginner guide](USER_GUIDE.md) covers a medical exercise and a Hospital failover. Review the UX head separately. Antigravity owns cloud configuration and hosted acceptance. The loopback exercise does not close CTO-07 or authorize M06-B. M01 still requires native evidence.

### M06-UX-R1 / 6A · incident network demonstration

The incident workspace embeds the canonical device/link map in the command center and incident details, overlays backend-selected incident/department/resource state, and replays each event's own persisted notification or return-ack trace. Failure demonstrations continue to use the existing session link controls. See the [classroom guide](DEMONSTRATION_GUIDE.md), [acceptance matrix](../tasks/M06-UX-ACCEPTANCE.md) and `docs/evidence/m06-ux/incident-network/`. After the final details disclosure and assertion corrections, local regression passed 161 API and all 19 compiled browser tests; the final build passed five foundation browser tests and the focused 6A journey. Fourteen Vitest tests, lint, typecheck, build, Ruff and format passed; npm audit found zero vulnerabilities. The owner acceptance service is running at `http://127.0.0.1:4180` with readiness at `/api/v1/ready`, a dedicated PostgreSQL 16.16 database at migration 0004, and byte-identical built assets; fresh Chromium opened it, started a demo session and showed the incident-report action with zero page errors. Keep original topology hashes, `runtime_verified=false`, hosted DB work and M01 native verification separate.
