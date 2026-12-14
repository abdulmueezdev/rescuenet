# AImemory — RescueNet engineering ledger

This is the durable shared project state. Append concise entries per task; prune superseded details into ADR links, never delete unresolved decisions. No private credentials, personal data, private reasoning, copied external skill packs or full logs. Treat claims as evidence-labelled. Read at start and update before each PR.

## CTO baseline before implementation | 2026-12-15
- Project: RescueNet, university CN project. All five member workstreams in scope. User owns repo/release; CTO plans/reviews; Codex implements; user executes native Packet Tracer where Codex cannot.
- Inputs read: proposal screenshot, team assignment, Slush design source, 15-skill Antigravity guide, `cnproject.pkt` (authenticated offline decode). User prefers Graphify + Ponytail + Chisle; reference repos in docs/RESEARCH.md; local skill paths are claimed by supplied guide, not confirmed in Codex.
- Source PT version 9.0.1.0858, 36 devices / 34 copper links; 33 networking nodes, 3 auxiliary power. SHA `2bf38805c02801c3adcd8134d305d4dd4531776e737d99e37d3c0a85f6affd1d`. Eight VLANs /24, four site routers, core, ISP and servers. Sanitized canonical JSON extracted; no raw XML in package. All 34 saved functional flags true; not proof of runtime.
- Open PT findings PT-01 through PT-09 in `docs/NETWORK_AUDIT.md`: PStaff1/HOp2/POp2 DHCP disabled; serialized PCs no IPs; core SPOF; server ACL scope; duplicate hospital floating static; excess services; FTP/DNS modes; simulated public IP; credential metadata. Native tests NOT RUN.
- Decision ADR-01..08: Flask; snapshot replica not live IPC; Postgres/Neon; React/TS/Vite; two Vercel projects; deterministic model; original 2D-first design and isolated demo sessions; preserve actual network. No paid services or production deployment approved.
- Reference browser tab: Well-Kept Secrets lesson exposed step counter, replay/pause/fit/fullscreen, insights and changed-state panel; no screenshot/css/source inspection. Tinycharts open tab and web source; license verification pending. REA not used. All third-party tools pending local security/compatibility audit.
- GitHub connector installed-repo search `RescueNet` returned no result; actual target unknown. No commits, PRs, deployments or app code made by CTO. Documentation package created locally. Codex M00 first assignment.

## Workstream status
| Item | Status | Evidence |
|---|---|---|
| Requirements/architecture/design | Baseline authored | PRD, DESIGN, docs |
| Static PT source audit | Completed | snapshot and audit; unique IDs/endpoints checked |
| Native network verification | Not run | PT evidence pending |
| Repo/skills/bootstrap | M00 approved and merged | [PR 1](https://github.com/abdulmueezdev/rescuenet/pull/1) |
| Backend and frontend | M02-A approved and merged; M02-B in progress | Flask API and approved M00 visuals |
| Database and simulation | M02-A verified; M02-B lifecycle and allocation | Disposable PostgreSQL, [M02-A evidence](docs/M02-A.md) |
| Deployment and E2E | Local and CI browser tests only | Hosting unverified |

### 2026-12-15 | M00 | Foundation approved
- Private [repository](https://github.com/abdulmueezdev/rescuenet), main base `9d9f39d50156826d8643f7d42782e3fcf77535bf`, `feat/m00-foundation`, [PR 1](https://github.com/abdulmueezdev/rescuenet/pull/1). API `b0903de`, web `086800e`, [CI passed on bef059a](https://github.com/abdulmueezdev/rescuenet/actions/runs/49391900441). CTO approved head `5d4b7e19981c787d871d1a84de45bcf91960a93e` with [successful CI](https://github.com/abdulmueezdev/rescuenet/actions/runs/49392396125). Owner merged as `c7a41557c74d8bb725b7b01074b16801eee0e7d4` (CTO-08).
- N01, U05, D01 and D02 partial. Apps, scripts, blank env template, lockfiles, workflow and [M00 evidence](docs/M00.md) added. ADR-01/02/06/08 retained. Canonical export copied by script into the API and checked byte for byte. [OpenAPI](apps/api/openapi.json) covers health, readiness and saved topology. Readiness needs a working PostgreSQL connection. No migrations, managed DB or Vercel preview.
- Local tests passed on the feature code and clean archive. Ruff, pip check, 15 pytest, Biome, TypeScript, 5 Vitest, build, 5 Playwright including axe and all widths. See evidence for initial failures and limitations. No Reticle MCP or SkillSpector. All 15 supplied guides read, Ponytail used as text only. Tinycharts personal skill installed outside the repo. Graphify 0.9.123 refreshed on allowed sources and docs (195 nodes, 236 edges). Queries found create_app and Inventory.
- M01 deferred pending a compatible host. M02-A authorized on feat/m02-a-emergency-engine. M02-B requires separate review. No change to PT-01 through PT-09.

### 2026-12-15 | M02-A | Isolated sessions and emergency classification

- Verified PR 1 merge and tree equality with the approved head. Fast-forwarded main to `c7a41557c74d8bb725b7b01074b16801eee0e7d4`. Branch `feat/m02-a-emergency-engine`, [PR 2](https://github.com/abdulmueezdev/rescuenet/pull/2). [CI passed on fe2bc55](https://github.com/abdulmueezdev/rescuenet/actions/runs/49397083597). Latest locally tested code `3e07156ad9cc5723224de23c3383f4ca9be22139`. The PR carries the review head and its CI run.
- A01, A02, partial A03 and A06, SEC-01 and SEC-02. [Task](tasks/M02-A-EMERGENCY-ENGINE.md), roadmap, data and simulation contracts, README and [verification record](docs/M02-A.md) updated. Changes in apps/api include Alembic 0001, grants, pinned requirements, Flask modules, tests and OpenAPI. Added the disposable Docker runner, updated the Actions workflow and isolated both browser suites in apps/web. No landing page or snapshot edits.
- PostgreSQL owns session state. Mutations use origin, CSRF, cookie, row locks, quotas and scoped receipts. Each report commits classification, pending notifications and ordered events together. No delivery, dispatch, allocation or reachability claim. Documented generator v1 and manual expiry cleanup. Runtime and migration roles separated.
- Chisle, skill-inspector and antislop-code at the M00 hashes, Ponytail text at `c01848810e995f356b91dfcf5d1d24fa8c5dda67`. Manual audits in verification record. Graphify 0.9.123 located create_app on the initial graph. Session query had no match, so inspected sources. Local refresh on 45 allowlisted files produced 335 nodes and 623 edges. Queries for classify and scoped confirmed report and transaction dependencies. Four entry/config files needed direct inspection. No graph committed.
- CTO-01 fresh servers, CTO-02 real readiness, CTO-03 database and transaction timeouts, CTO-04 schema checks for 12 operations, CTO-08 recorded above. Initial quota test targeted a blueprint instead of the module. Corrected the import alias and exercised the actual 100-report cap. Cleared inherited libpq settings before provisioning. Re-ran with deliberately invalid service and TTL values. 74 pytest passed on PostgreSQL 16.16, including six concurrent duplicates, injected rollback, expiry, isolation and deadline rollback. One database browser test passed. Ruff, format, pip check, Biome, TypeScript, npm audit, five Vitest, build and five foundation Playwright tests including axe passed. Original .pkt and both snapshot hashes match M00.
- Native M01 deferred pending a compatible host. CTO-05 through CTO-07 now have milestone definitions below. No preview, production, Neon or M03 work.

### 2026-12-15 | M02-B | Lifecycle and resource recovery authorized

- Owner/CTO merged approved M02-A head `ecbec83ac6cf8820e1d55f1de511977398b2ecb9` as `89dbbc15b828c4eee815385cd2d4c32a467f8be5`. GitHub Actions passed on [run 49397723080](https://github.com/abdulmueezdev/rescuenet/actions/runs/49397723080). Local main verified at the merge commit. Branch `feat/m02-b-resource-lifecycle` created cleanly from that baseline.
- Authorized assignment: [M02-B task](tasks/M02-B-RESOURCE-LIFECYCLE.md). CTO-09 route identity and migration; CTO-10 reset receipt invalidation and monotonic counters; CTO-12 bounded terminal/recovery quotas. Lifecycle, transactional allocation, shortage reporting, acknowledgment only after delivered, release on resolution/cancellation, and bounded simulation clock. No fabricated delivery or M03 work.
- CTO follow-ups: CTO-05 modularize frontend feature code during M04; CTO-06 preserve topology provenance, hash and revision handling during M03; CTO-07 verify paired frontend/API/database Vercel deployment during M06; CTO-11 migration-aware readiness before public deployment; CTO-13 bounded expiry cleanup and public traffic protection before deployment; CTO-14 protect future PATCH operations with complete mutation middleware during M03.
- Skills verified against M00 hashes: Graphify 0.9.123, Chisle, Ponytail text-only revision `c01848810e995f356b91dfcf5d1d24fa8c5dda67`, skill-inspector, database-architect, backend-architect, api-security-best-practices, testing-qa, find-bugs, code-review-excellence and antislop-code. No new dependency or external code planned. Record SkillSpector availability and manual review with evidence.
- Changes, migration, tests, CI, exact branch head and PR URL to be appended after verification. Native Packet Tracer remains deferred. Await CTO review before M03.

## Append template (one per task)
```
### YYYY-MM-DD | Mxx | task title
- Base SHA / branch / PR URL / head SHA (when known):
- Scope / requirement IDs:
- Decisions / ADR links:
- Skills actually read (name, path or version) and tools used:
- Changes / files:
- Tests actually run, result and evidence link:
- Blockers / risks / follow-ups:
- Next bounded task:
```
