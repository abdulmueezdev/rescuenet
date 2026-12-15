# Verification and CTO acceptance matrix

Baseline date 2026-12-15. All tests initially NOT RUN except static snapshot checks (36 unique IDs, 34 links, endpoints valid, authenticated offline decode). Run from clean checkout. Evidence is required per ID. Screenshots demonstrate appearance only, not correctness. Native PT results, API test logs and UI live proof are separate. No marking test passed from source inspection.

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
| API-A03 | M03-A + M03-A-R1 pure routing/failover/ACL-tuple/switch-rejection/exhaustive `27x26` invariants (`test_network_model.py`) + session overlay/trace/provenance API (`test_network_api.py`); delivery/retry/ACK integration remains M03-B | 105 API tests passed on PostgreSQL 16.16; delivery pending M03-B |
| API-A04 | shortage partial response; simultaneous requests cannot exceed capacity, duplicate idempotency key one allocation | PostgreSQL transaction tests (verified M02-B) |
| API-A05 | invalid transitions 409, resolve/cancel release once, terminal repeat no extra capacity, history persisted | integration test (verified M02-B) |
| API-A06 | reproducible seed and steps, reset affects own session only (including topology overrides and revision), replay/trace `REPEATABLE READ, READ ONLY` snapshot consistency & zero writes | unit + PostgreSQL `threading.Event` concurrency + DB E2E |
| SEC-01 | session A cannot access/mutate B incident, topology overrides or analytics; invalid CSRF/origin on POST/PATCH/trace rejected; safe canonical route IDs (`404` on escaped/oversized params); quota 429 & rollover | integration + E2E (105 API tests + DB E2E) |
| SEC-02 | invalid types, SQL injection text, XSS payload displayed as text, secret scan, no raw .pkt/XML exposed | automated scans and tests |
| UI-U01 | report form → classified details → dispatch → acknowledge → allocate → respond → resolve; metrics update | Playwright browser assertions/network |
| UI-U02 | graph matches data, select device/link, fail/restore, unreachable/core case | unit + Playwright |
| UI-U03 | each lab step previous/next, pause/replay, terminal result matches trace, reduced motion static | Vitest and Playwright |
| UI-U04 | analytics filters, denominator/units, no-data state, compare DB fixtures | integration + browser |
| UI-U05 | mobile 360/768 desktop 1440, keyboard-only, focus, labels, reduced motion, no console errors | screenshots + axe + manual checks |
| OPS-D01 | frontend preview → API readiness → new session → persist incident across reload/restart; exact origin/secret scope | preview URL + smoke output |
| OPS-D02 | all P0 passed, docs and PR SHA match, fresh setup, viva scenario complete | PR/CI evidence and release checklist |

## Minimum CI jobs
Frontend: locked install (`npm ci` or chosen manager frozen), lint, typecheck, unit, build. API: locked install, lint/format check, pytest; Postgres service container and migration from empty + previous schema when applicable. Contract: validate OpenAPI and topology snapshot; verify generated copy hash. Integration: boot real UI/API with test DB, browser E2E and axe (no production secrets on untrusted PR). Security: secret scan, reviewed dependency checks, license inventory, no committed raw decrypted data. Upload sanitized reports on failure. Pin reviewed GitHub Actions SHAs and use least permissions. CI must fail if required test fails; no `continue-on-error` to hide gates.

## Browser proof
Use Reticle only if local installation audited and MCP available (guide targets Antigravity); declare intent first, inspect session diagnostics, execute act-and-wait and assert DOM/network/console; require verified yes and gate if supported. If absent use Playwright with explicit network + DOM assertions, trace/console evidence and screenshots; mark Reticle unavailable, not passed. Reticle SDK dev-only, audit outbound destinations before enabling; no unapproved external push. Test viewport and interaction with no mock backend in E2E.

## Review rubric
P0 blockers: wrong topology, synthetic data labelled live, auth leak, data loss/negative resources, broken core journey, test gaps, inaccessible controls, exposed secrets, unreviewed dependency/license, false claims. P1: visual polish/performance gaps or optional features. A PR review is one of APPROVE, REQUEST_CHANGES, BLOCKED_BY_EVIDENCE with file/line, severity, reproducible action, expected outcome. CTO approval references exact SHA and checks; changed head requires re-review. Do not merge own PR without agreed review gate. No production release until all P0 pass or owner explicitly narrows scope with documented reason.
