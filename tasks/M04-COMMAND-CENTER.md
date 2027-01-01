# Task M04 — Professional API-Backed Emergency Command Center

- **Branch:** `feat/m04-command-center`
- **Base (`main`):** `16239f97ee606d4ccf7143cfe565598f7871d209` (PR #5 merge of approved M03-B head `1dadef9465d9168b54a5db025b763dea64d03e00`)
- **Status:** Authorized M04 implementation in progress; M05, M06, and cloud deployment remain not started.

## Scope & Acceptance Criteria

1. **CTO-23 — Analytics Date-Time Contract Alignment (`apps/api`):**
   - Align `_parse_utc_timestamp` in `apps/api/rescuenet/analytics.py` strictly with `apps/api/openapi.json` (`1.3.1`) for RFC 3339 UTC `date-time` strings (`YYYY-MM-DDTHH:MM:SS(.f{1,6})?(Z|+00:00)`), preserving `from <= to` and inclusive `from` / exclusive `to`.
   - Validate all parameter schemas in `apps/api/tests/test_contract.py` and add narrow regression tests in `apps/api/tests/test_dispatch_m03b.py`.

2. **CTO-05 — Modular Frontend Architecture & Typed API Client (`apps/web/src/`):**
   - Refactor monolithic `apps/web/src/main.tsx` into bootstrapping only; organize modules cleanly across `app/`, `components/`, `lib/api/`, and `features/{home,session,incidents,departments,network,analytics,simulation}`.
   - Implement one consistent typed client covering all 21 OpenAPI operations over same-origin `/api/v1` with `credentials: 'same-origin'`, `cache: 'no-store'`, abortable reads, bounded timeouts, JSON envelope checks, structured `ApiError`, and session-scoped TanStack Query caches (`sKey(session.id, ...)`).
   - Maintain in-memory CSRF credentials and sticky `Idempotency-Key` retention only for uncertain retries of the same payload; sync `session.version` after every mutation; recover `401` expiry cleanly and require explicit `alertdialog` confirmation for `reset`.

3. **Operational UI Routes & Real Backend Integration:**
   - Preserve the approved `/` landing page and locally bundled Inter / Bowlby One fonts.
   - `/command`: session status + manual clock stepping (`+5s`, `+15s`, `+30s`, `+60s`), Report emergency modal (`medical|fire|security|disaster`, `0..100`, flags, `<=200` char fictional description warning against real PII), 4 seeded scenario buttons, incident queue with status/severity filters, department pool availability/reachability, disruption notice, recent events, and empty/loading/unavailable/expired states.
   - `/incidents/:id`: classification score breakdown, notification cards with `attempt_count`, historical `path_trace`, backup cost/links, return-path `ack_trace`, gated `Acknowledge` and `Retry delivery` (max 5 attempts), resource allocation & `shortage_reason` table, chronological timeline, lifecycle buttons (`Dispatch`, `Mark responding`, `Resolve`, `Cancel`), `409 stale_version` refresh, duplicate-click serialization, and uncertain-retry recovery.
   - `/network`: session-scoped operational failure controls (`link-26`..`link-30`, `link-33`, `link-34`) via `GET /topology/state` and `PATCH /topology/links/{id}` (plus `RouteTracePanel` on `/network/trace` for the 27 routed endpoints) alongside the preserved public saved snapshot inventory.
   - `/analytics`: real `GET /api/v1/analytics` cohort counts, delivery denominators/rates (`Unavailable` when null, never `0`), response times with included/excluded counts, UTC date/type/status filters with explicit cohort-vs-current-state explanation, and original accessible SVG/CSS bar charts paired with companion tables.

4. **CTO-24 — Real UI Playwright + Axe Verification & Visual Evidence:**
   - Upgrade `apps/web/tests/database.spec.ts` to exercise mandatory UI Journeys A–J via real clicks, form fills, navigation, reload persistence, separate context isolation, `409`/`401`/timeout recovery, analytics accuracy, keyboard navigation, axe WCAG 2.2 AA, and `360px`/`768px`/`1440px` zero horizontal overflow against disposable PostgreSQL + Flask.
   - Capture and visually inspect all 13 required seeded synthetic screenshots (`docs/evidence/m04/`).
   - Keep `DESIGN.md`, `docs/reference/SLUSH-DESIGN-SOURCE.md`, `cnproject.pkt`, and both snapshot files byte-for-byte unchanged, refresh Graphify, and open PR #6 without merging.
