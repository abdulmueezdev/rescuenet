# Implementation roadmap and ownership

Plan sequentially by dependencies, not arbitrary calendar promises. CTO owns decisions and review; Codex executes code and records evidence; user operates native Packet Tracer where necessary and authorizes hosting/release. All five workstreams are in scope. Each phase is a separate reviewable PR; each meaningful change committed, not one massive final commit. A phase can be split further, but no later phase assumed done.

| Milestone | Workstream / deliverable | Gate and dependency |
|---|---|---|
| M00 | repo & skill discovery, dependency/security audit, docs, Flask + Vite skeleton, snapshot validate, local and preview health | first PR; no overwrite, no unreviewed install, no prod |
| M01 | Members 1–3: native topology verification, fix three PC DHCP, routing/ACL/service/failover tests, evidence and revised snapshot | requires actual PT GUI; can proceed in parallel with M00 documentation |
| M02 | Member 4: PostgreSQL schema, migrations, isolated sessions, incident classifier, lifecycle, idempotency and resource locking | M00; unit/DB tests, API contracts |
| M03 | Member 4: graph, route trace, notifications, link overlay, deterministic steps, analytics | M02 and snapshot; failover cases; not full IOS emulator |
| M04 | Member 5: design system, dashboard, report & dispatch workflow, real backend integration, incident detail and analytics | M02/M03; live UI proof |
| M05 | Members 4–5: network explorer, six protocol labs, original animation and readable mobile controls | M03/M04; model outputs drive animation; all P0 lessons |
| M06 | Full-system test, security, accessibility, performance, native evidence reconciliation; Vercel staging/production after approval | M01–M05; P0 acceptance matrix, no false live claims |
| M07 | submission package: clean `.pkt`, report, architecture diagrams, demo/viva, final tagged release and backup | M06, owner acceptance |

## Release checklist
- [ ] Exact source and working `.pkt` hashes + runtime evidence N01–N06.
- [ ] Frontend and backend correct commit, working URLs, persisted state, security and accessibility pass.
- [ ] Every P0 mapped to test ID and proof, open limitations labelled.
- [ ] Docs updated, AImemory current, no secrets or third-party restricted assets, licenses tracked.
- [ ] User approves release; tag `v1.0.0` only after validation; preserve final reproducible snapshot and evidence.

## Scope control
Visual excellence must not postpone network and backend correctness. Optional isometric cutaway/landing illustration after the MVP vertical slice; do not import multiple large animation frameworks. Optional PT IPC spike only after P0. Any requirement change gets a PRD diff, ADR, test impact and explicit CTO/user approval. Risk register: native PT access (high; user runs), unknown GitHub target (blocker for review), data isolation (high; tests), serverless deployment (medium; preview spike), external tool supply chain (high; audit), visual overengineering (medium; 2D first), raw binary credentials (high; private storage), core SPOF (document limitation rather than claim HA).
