# Implementation roadmap and ownership

Plan sequentially by dependencies, not arbitrary calendar promises. CTO owns decisions and review; Codex executes code and records evidence; user operates native Packet Tracer where necessary and authorizes hosting/release. All five workstreams are in scope. Each phase is a separate reviewable PR; each meaningful change committed, not one massive final commit. A phase can be split further, but no later phase assumed done.

| Milestone | Workstream / deliverable | Gate and dependency |
|---|---|---|
| M00 | repo & skill discovery, dependency/security audit, docs, Flask + Vite skeleton, snapshot validate, local and preview health | first PR; no overwrite, no unreviewed install, no prod |
| M01 | Members 1–3: native topology verification, fix three PC DHCP, routing/ACL/service/failover tests, evidence and revised snapshot | Deferred on Ubuntu until a compatible native environment is available. All evidence still required. |
| [M02-A](../tasks/M02-A-EMERGENCY-ENGINE.md) | Member 4 · PostgreSQL, migrations, session isolation, deterministic classification, generation, pending notifications, events and idempotency | Approved M00, real PostgreSQL and contract tests |
| M02-B | Member 4 · Lifecycle and resource allocation under locks, partial shortage, cancellation and release | Separate CTO review of M02-A and authorization. Delivery still depends on M03. |
| M03 | Member 4: graph, route trace, notifications, link overlay, deterministic steps, analytics | M02-B and snapshot; failover cases; not full IOS emulator |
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
Visual excellence must not postpone network and backend correctness. Optional isometric cutaway/landing illustration after the MVP vertical slice; do not import multiple large animation frameworks. Optional PT IPC spike only after P0. Any requirement change gets a PRD diff, ADR, test impact and explicit CTO/user approval. Risk register: native PT access (high; user runs), data isolation (high; tests), serverless deployment (medium; preview spike), external tool supply chain (high; audit), visual overengineering (medium; 2D first), raw binary credentials (high; private storage), core SPOF (document limitation rather than claim HA).


## Open CTO follow-ups

CTO-05, CTO-06 and CTO-07 remain open. The authorization names these IDs without descriptions or milestone mappings. Retain them for CTO clarification before assigning implementation work or closing a milestone that depends on them.
