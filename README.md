# RescueNet | CTO baseline v1.0

**Date:** 2026-12-15 · **Status:** Architecture and source audit completed; implementation not started or verified.  
**Purpose:** University Computer Networks project, synthetic emergency response simulator and interactive networking lab. Not a real emergency service.

Start with this file, `AGENTS.md`, `AImemory.md`, and `tasks/M00-FOUNDATION.md`. All requirements marked P0 must pass before final submission. The user owns the repository and release; CTO defines requirements and reviews; Codex writes and tests code. The five assigned workstreams are all in scope, not five independent products.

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
| [Deployment](docs/DEPLOYMENT.md) | Local dev, CI, Vercel, Neon, release gates |
| [Roadmap](docs/ROADMAP.md) | Phases, owner, dependencies, deliverables |
| [Research](docs/RESEARCH.md) | Reference tools and adoption decisions |
| [Demo](docs/DEMO_AND_VIVA.md) | End-to-end presentation and examiner questions |
| [AGENTS.md](AGENTS.md) | Codex operating contract |
| [AImemory.md](AImemory.md) | Persistent engineering decision/evidence ledger |
| [M00](tasks/M00-FOUNDATION.md) | First bounded assignment for Codex |
| [Topology snapshot](network/topology.snapshot.json) | Sanitized data extracted from supplied .pkt; not live telemetry |

## Getting started
1. Extract this folder into your project workspace. Preserve your existing code and Git history; do not overwrite a conflicting file without reviewing its diff. Keep the original `cnproject.pkt` unchanged in a local private folder; use a copy for Packet Tracer edits. It was not copied into this package because it contains saved account/configuration metadata. The included JSON is safe-by-design allowlisted data, not raw XML.
2. Keep `docs/reference/` as local references until you decide whether publication is appropriate (the orchestrator guide contains local machine paths). Use a private repository initially. Do not commit raw paid skill packs or credentials.
3. Give Codex `tasks/M00-FOUNDATION.md`. It must locate the repo and skills, produce inventory/evidence and an initial preview, then push a feature branch and return a PR URL and exact head SHA. Do not grant it access to unrelated repositories or production secrets.
4. Return the PR URL to the CTO for review. GitHub connection search found no installed repository named RescueNet on 2026-12-15; no remote was changed by this package.

## Evidence language
**Observed** = extracted from supplied file or inspected source. **Proposed** = design decision. **Simulated** = model output, not measurements. **Verified** = a specific runtime test with evidence. Never conflate the four.
