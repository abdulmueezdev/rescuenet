# Verification and CTO acceptance matrix

Baseline date 2026-12-15. Native tests remain pending. See milestone records for automated results. Initial evidence consisted of static snapshot checks (36 unique IDs, 34 links, endpoints valid, authenticated offline decode). Run from clean checkout. Evidence is required per ID. Screenshots demonstrate appearance only, not correctness. Native PT results, API test logs and UI live proof are separate. No marking test passed from source inspection.

| Test ID / requirement | Test action and expected result | Evidence |
|---|---|---|
| PT-N01 | Open copy in compatible Packet Tracer, inventory and 34 copper links match snapshot; auxiliary power accounted | screenshot + file hash |
| PT-N02 | Verify eight VLANs and trunk; ping between allowed subnets; observe isolated L2 broadcast | show vlan/trunk/interfaces and ping |
| PT-N03 | Renew DHCP on all 16 clients, including 3 disabled; correct network/gateway/DNS, no duplicate leases | bindings + client config |
| PT-N04 | DNS A record resolves, HTTP page loads, FTP ops upload/download test and staff denied, SMTP send and POP3 retrieve | protocol screenshots/CLI |
| PT-N05a | OSPF neighbors, all eight routes, static default and floating AD, verify routing table | show ip ospf neighbor/route |
| PT-N05b | two clients to simulated ISP server, PAT shared global IP with unique ports | show ip nat translations |
| PT-N05c | allow DNS/HTTP/email/ops FTP; deny staff FTP/other server access, expected ACL hits | positive + negative ACL outputs |
| PT-N06 | disable H uplink and F uplink separately, observe backup then restore; core failure not recoverable | traceroute, route, timing, before/after |
| API-A01/A02 | valid incident, invalid inputs, scoring boundaries, reasons, deterministic seed | pytest unit + integration (verified M02-A/M02-B) |
| API-A03 | M03-A/R1 pure routing/failover/ACL-tuple/switch-rejection/exhaustive `27x26` invariants + M03-B modeled ICMP delivery (`delivered`/`unreachable`/controlled `blocked`), max 5 retries, return-path ack, persisted traces & M04 `CTO-23` strict RFC 3339 UTC parameter alignment (`test_dispatch_m03b.py`, `test_contract.py`) | **112 API tests** passed on PostgreSQL 16.16 (zero-SQL public dispatch journey + OpenAPI `1.3.1` contract check) |
| API-A04 | shortage partial response; current-network-unreachable allocation gating; simultaneous `Barrier(2)` requests cannot exceed capacity, duplicate idempotency key one allocation | PostgreSQL transaction tests (`test_lifecycle.py` + `test_dispatch_m03b.py` Scenarios F/G) |
| API-A05 | invalid transitions 409, resolve/cancel release once, terminal repeat no extra capacity, active unit preservation across network failure, history persisted | integration test (`test_lifecycle.py` + `test_dispatch_m03b.py`) |
| API-A06 | reproducible seed and steps, reset affects own session only (including topology overrides and revision), replay/trace/analytics `REPEATABLE READ, READ ONLY` snapshot consistency & zero writes | unit + PostgreSQL `threading.Event` / `Barrier` concurrency + DB E2E |
| SEC-01 | session A cannot access/mutate B incident, notification retry/ack, topology overrides or analytics; invalid CSRF/origin on POST/PATCH/trace rejected; safe canonical route IDs; quota/attempt exhaustion recovery & rollover | integration + E2E (112 API tests + DB E2E) |
| SEC-02 | invalid types, SQL injection text, XSS payload displayed as text, secret scan, no raw .pkt/XML exposed | automated scans and tests |
| UI-U01 | real UI report/generate → classified details → dispatch → acknowledge → allocate → shortage & cancel recovery → step clock → respond → resolve → analytics + reset; stale-version, uncertain-key replay & 401 expiry (`Journeys A, E, F, G, H`) | **5 DB-backed Playwright tests** + **9 Vitest tests** passed on PostgreSQL 16.16 |
| UI-U02 | `/network` operational link controls (`link-26`..`link-30`, `link-33`, `link-34`), cost `101` backup routing, return-path ack error recovery, `/network/trace` inspector & saved 36/34 snapshot (`Journeys B, C, D`); M05 adds canonical device inspection and historical route invalidation | DB Playwright (`Journeys B, C, D`) + foundation Playwright (`5 passed`) |
| UI-U03 | each lab step previous/next, pause/replay, terminal result matches trace, reduced motion static | [M05](M05.md) · labs.spec.ts, model.test.ts and test_labs.py |
| UI-U04 | `/analytics` SQL-backed cohort UI (`BarChart` + tables), validated UTC date/type/status filters, explicit denominators & `"Unavailable"` handling (`Journey I`) + `CTO-23` RFC 3339 checks | Verified in DB Playwright `Journey I` + `112 API tests` |
| UI-U05 | mobile `360px` / `768px` / `1440px`, 200-char wrapping, responsive tables, keyboard dialogs, focus restoration, reduced motion, zero horizontal overflow, axe WCAG 2.2 AA (`Journey J`) | Foundation Playwright (`5`) + DB Playwright (`5`) + **13 inspected screenshots** (`docs/evidence/m04/`) |
| OPS-D01 | M06-A readiness: schema check `0004` (`CTO-11`), bounded cleanup + pre-DB protection + transaction-pooler `SET LOCAL` (`CTO-13`/`CTO-37`), Vercel web↔API proxy + `_vercel_share` clean-browser checks (`/`, `/command`, `/network`, `/labs`, `/labs/ospf`, `/analytics`, `360px`/`768px`, `/api/v1/health` 200, `/api/v1/topology` 200, `/api/other` 404, `/ready` 503 `database_not_configured`), and hosted DB preview smoke once hosted PostgreSQL is provisioned (`CTO-07`) | **161 API tests** + `test_postgres.py` (`0001`→`0003`→`0004`, empty DB, `grants.sql`, cleanup concurrency/cascade, `5d0c727` CI `49550391805`); live preview clean-browser verification passed (`M06.md`); hosted DB smoke blocked on owner DB plan/quota unblock |
| OPS-D02 | all P0 passed, docs and PR SHA match, fresh setup, viva scenario complete | PR/CI evidence and release checklist |

## Minimum CI jobs
Frontend: locked install (`npm ci` or chosen manager frozen), lint, typecheck, unit, build. API: locked install, lint/format check, pytest; Postgres service container and migration from empty + previous schema when applicable. Contract: validate OpenAPI and topology snapshot; verify generated copy hash. Integration: boot real UI/API with test DB, browser E2E and axe (no production secrets on untrusted PR). Security: secret scan, reviewed dependency checks, license inventory, no committed raw decrypted data. Upload sanitized reports on failure. Pin reviewed GitHub Actions SHAs and use least permissions. CI must fail if required test fails; no `continue-on-error` to hide gates.

## Browser proof
Use Reticle only if local installation audited and MCP available (guide targets Antigravity); declare intent first, inspect session diagnostics, execute act-and-wait and assert DOM/network/console; require verified yes and gate if supported. If absent use Playwright with explicit network + DOM assertions, trace/console evidence and screenshots; mark Reticle unavailable, not passed. Reticle SDK dev-only, audit outbound destinations before enabling; no unapproved external push. Test viewport and interaction with no mock backend in E2E.

## Review rubric
P0 blockers: wrong topology, synthetic data labelled live, auth leak, data loss/negative resources, broken core journey, test gaps, inaccessible controls, exposed secrets, unreviewed dependency/license, false claims. P1: visual polish/performance gaps or optional features. A PR review is one of APPROVE, REQUEST_CHANGES, BLOCKED_BY_EVIDENCE with file/line, severity, reproducible action, expected outcome. CTO approval references exact SHA and checks; changed head requires re-review. Do not merge own PR without agreed review gate. No production release until all P0 pass or owner explicitly narrows scope with documented reason.

## M05 regression

Run [the complete commands and capture protocol](M05.md#reproduce). API-A07 checks 29 lesson/scenario pairs, bounded physical steps, direction and transport, deterministic output, denied and unsupported flows, disabled DHCP, one revision under concurrent writes and unchanged counters. Contract coverage now spans 22 operations. UI-U02/U03/U05 exercise 36 devices, 34 links, inspections, filters, pan, reset, cost 1 → 101 → unreachable, core and Fire cases, keyboard and focus view, link changes across tabs, stale and expired sessions, motion and cleanup. M04 loss-after-commit and failed-refresh cases remain mandatory. Use a disposable database and a real browser. Record sample intervals independently of capture overhead.

For a complete run, scripts/test_postgres.py clones the newly migrated database before pytest creates any sessions. Browser tests connect to this fresh copy as the runtime role. Keep both suites independent of wall-clock speed and preserve the application issuance limit. The legacy upgrade fixture remains separate.

## M06-UX regression contract

Use the locked environment from the foundation workflow. Run `npm run build` and `npm run e2e` in apps/web, then `python scripts/test_postgres.py` at root with the API environment active. The latter owns its disposable database and invokes the database Playwright config. Leave ports 4173 and 5011 free for those checks. Do not point the script at an existing database.

| ID | Measurable check | Evidence |
| --- | --- | --- |
| UX-01 | Report one medical incident, use the primary controls through acknowledgment, reserve an ambulance, mark responding, advance 15 s, resolve and reload. The released unit must still appear. | database.spec.ts, M06-UX plus the shared header refresh regression |
| UX-02 | Compare browser, scroll container and every device/link bound at 1366×768, 1280×800, 1440×900, 1920×1080, 768×1024, 360×800. At 125% root text size audit overflow, keyboard focus, selection and Escape. | labs.spec.ts, M06-UX overview |
| UX-03 | Measure SVG transform and first cable dash offset, pause and compare position, resize, change 0.5× to 2×, resume, show all links, replay, signal tab hiding, enable reduced motion and invalidate the destination. Session version must stay zero. | labs.spec.ts, M06-UX motion plus M05 RAF and historical overlay tests |
| UX-04 | Verify returned costs 1 and 101, inspect the link list, sever both paths, verify no moving packet, restore and retry. Exercise all six lessons, ACL denials, PAT reversal and candidate vs forwarding steps. | database, labs and desktop-review suites, [local captures](evidence/m06-ux/) |

The visibility event test injects the hidden flag because the automated Chromium windows can remain visible simultaneously. This assertion is distinct from the measured play/pause and offscreen cleanup tests. The [acceptance record](../tasks/M06-UX-ACCEPTANCE.md) separates local results from hosted release gates.

## M06-UX-R1 · Incident network workspace

Run `python scripts/test_postgres.py` with the locked API environment. It provisions a disposable, migrated PostgreSQL database and invokes the compiled-asset Flask/Playwright configuration. `database.spec.ts` verifies report-to-map location and actual classification, exactly 36 devices/34 links, no packet before a confirmed send, visible SVG marker movement, independent acknowledgment return route, cost 1 and backup cost 101, unreachable outcomes, link recovery, incident/session report exports, sequential playback, four-department classification, replay after reload, session isolation, and read-only playback. The viewport test uses the required `1366×768` primary laptop size. `labs.spec.ts` checks map fit and actual packet/cable movement, lifecycle cleanup, reduced-motion behavior, keyboard controls and axe WCAG 2.2 AA. A screenshot is evidence of appearance; event payload and Playwright/API assertions are evidence of route and persistence correctness.

Capture the full-topology, moving-forward, return-acknowledgment and presentation frames in `docs/evidence/m06-ux/incident-network/`. The saved route is historical evidence; do not validate playback against current route calculation. Current disabled-link state must be labeled separately when the historical disabled-link list was not recorded. Reticle MCP is not connected in this local Codex environment; Playwright and axe are the available browser evidence and no Reticle verdict is claimed.

Recorded local verification on 15 December 2026: 161 PostgreSQL API tests and 19 compiled-asset database browser tests passed before the final details disclosure; the latest built assets then passed 5 foundation browser tests and the focused 6A database browser test (1/1). Fourteen Vitest tests, Biome lint, TypeScript, Ruff check/format and the Vite production build passed; npm audit reported zero vulnerabilities. See [M06-UX acceptance evidence](../tasks/M06-UX-ACCEPTANCE.md) for the exact URL, database revision, served asset comparison and screenshots.
