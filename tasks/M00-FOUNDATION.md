# Codex task M00 — foundation and first PR

You are the coding agent for RescueNet. CTO supplies documentation and reviews exact GitHub PR commits. Implement **only foundation** in this task; do not implement entire app or change Packet Tracer config yet. Read `AGENTS.md`, `AImemory.md`, `README.md`, `PRD.md`, `DESIGN.md`, `docs/SYSTEM_ARCHITECTURE.md`, `docs/NETWORK_AUDIT.md`, `docs/DEPLOYMENT.md`, `docs/RESEARCH.md`, `docs/TEST_PLAN.md` and canonical `network/topology.snapshot.json`.

## 0. Discover and secure
- Locate current repo; show root, branch, status, remote and existing files. Preserve changes, avoid overwriting supplied files. If no remote, report or create only authorized private repo via available GitHub CLI; no guessed remote. Keep original cnproject.pkt private; verify SHA against audit, do not modify it or publish decrypted contents.
- Read actual local `skill-inspector`, `chisle`, `baseline-ui`, `antislop`, `antislop-ui`, `antislop-code`, `antislop-copywriting`, `fixing-accessibility`, `fixing-metadata`, `reticle` as relevant. Explicit paths are documented in AGENTS.md and source guide; use native Codex file read. Check Graphify, Ponytail, Tinycharts, GitHub/Vercel/browser tools and MCP inventory without exposing secrets. Record available/missing/status. Audit Graphify/Ponytail before running; no blind install. If approved existing versions, initialize local project graph, use bounded queries; update at end. Use Chisle/Ponytail efficiency rules; no token-saving claims without data.
- Review `well-kept-secrets.vercel.app` normally in browser if accessible, capture your own non-sensitive reference notes for step/replay/insight patterns, not private code/components. Do not download every visual repository. Use original RescueNet design.

## 1. Establish workspace
- Create branch `feat/m00-foundation` from correct base. Copy documentation and snapshot with review; reference guide local-only if public repo. If existing stack differs, report and preserve; reconcile with CTO before disruptive changes.
- Create `apps/web` Vite React/TypeScript skeleton, route placeholders with accurate TODO labels, root design tokens and small accessible nav. `/` and `/command` basic original layout, persistent educational notice; no fake incident counts/working features. No large animation dependency yet. Use a visible loading/error state for API health.
- Create `apps/api` Python Flask app factory, `/api/v1/health` and `/api/v1/ready`; implement read-only `/api/v1/topology` from validated sanitized snapshot with source label. Readiness can report DB not configured (503) until M02; document, don't fake green. If DB connection is configured in M00, simple `SELECT 1` readiness only. Use exact schema/metadata and no raw data. Decide tested canonical snapshot packaging strategy and enforce byte/hash equality.
- Add local setup docs and `.env.example` with no values; lock versions; configure Vite dev proxy, API route fallback check, lint/typecheck/unit/build scripts, baseline GitHub Actions without privileged secrets. Choose minimal dependencies. Pin reviewed Actions commits. Don't configure production or purchase services.

## 2. Verify
- Snapshot has 36 unique nodes, 34 unique links, all endpoints present, 33 packet nodes and 3 power devices, backup links H–P and F–R; check SHA/provenance, malformed data rejected. Test API status and snapshot response, no private XML/credentials. Test UI health loading/error and render at 360/768/1440. Run lint/typecheck/build, pytest, Playwright smoke with actual API; Reticle live proof if installed/audited, fallback documented. No mocked integration claim. If Vercel target known/authorized, paired preview web/API smoke (not prod); if unavailable, state blocker and local result.
- Record exact commands, counts and outcomes; list runtime limitations, no fictitious results. Update AImemory and docs if decisions differ; Graphify refresh after changes if available. Commit in meaningful slices (`docs: establish CTO baseline`, `feat: bootstrap web and api`, `test: verify topology contract`, `ci: add foundation checks` as applicable).
- Push correct branch, open PR with requirement IDs N01/D01/D02 partial, test evidence, exact SHA, preview URL if available, dependency/security review and next task. Do not merge. If remote unavailable, provide local commit SHAs and precise setup needed; do not claim push.

## Return to CTO (concise, but complete)
```
Repo / PR / branch / exact HEAD:
Skills read + versions/paths / graph status:
Implemented / changed files:
Tests actually run (pass/fail/skipped + evidence):
Local URLs / preview URL or blocker:
Security/license findings and unresolved issues:
AImemory updated: yes/no
Next: M01 native PT verification and M02 backend (after review)
```
