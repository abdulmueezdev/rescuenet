# M05-D · Desktop completion

Owner priority · 15 December 2026. Continue on `feat/m05-interactive-network-labs`, PR #7. Preserve mobile behavior and tests. No merge, deployment, schema changes, new runtime dependencies, native Packet Tracer claims, or redesign of the saved topology.

## Acceptance viewports

- [x] Primary 1366×768
- [x] 1280×800
- [x] 1440×900
- [x] 1920×1080

## Page-by-page checklist

Complete each stage, verify the actual browser view, capture evidence and commit before advancing.

1. **Shared desktop system** · header/navigation, width, type, spacing, buttons, forms, panels, focus, statuses, loading/errors. Preserve light Slush palette and small-screen branches.
   - [x] Audit at four desktop viewports
   - [x] Verify keyboard focus, visible states, forms, page status and axe at 1366×768
   - [x] Verify all main page routes at four desktop viewports without horizontal overflow
   - [x] Preserve governing colors, type, width and border tokens. Existing shared shell is consistent, so no new global tokens or overrides were needed.
   - [x] Capture shared shell evidence with final desktop screenshots
   - [x] Re-run existing mobile browser tests after desktop refinements
2. **Landing page** · actual project purpose, working calls to action, original art and restrained motion.
   - [x] Inspect desktop fold and full page
   - [x] Verify all five walkthrough links reach their intended page
   - [x] Capture and inspect 1366×768 and full page. The existing Slush art remains intact.
3. **Command center** · emergency reporting, seeded scenarios, queue, departments/resources, activity and clock.
   - [x] Inspect empty and active sessions at 1366×768
   - [x] Improve desktop density with live session data. Department status is two-by-two beside the queue; recent activity sits below the queue.
   - [x] Verify report/reset dialogs, seeded generation, status filter/clear and incident navigation
   - [x] Assert desktop panel placement and department card rows in Playwright; axe passes in both session states.
4. **Incident detail** · classification, lifecycle, notifications, historical paths, acknowledgments, allocation/shortages and timeline.
   - [x] Inspect classified, dispatched, acknowledged, allocated, responding and resolved states against live disposable PostgreSQL data.
   - [x] Place the summary and operator controls side-by-side on desktop; compact the intro so all workflow buttons fit at 1366×768. Keep mobile stacking and all incident details.
   - [x] Verify return-path acknowledgments, allocation, transition/release outcomes, four historical delivery trace labels and chronological timeline placement. Playwright asserts all operator buttons remain within the laptop viewport; axe passes for each major incident state.
   - [x] Capture exact 1366×768 and full-page classified/dispatched/resolved evidence plus all intermediate state viewports in `docs/evidence/m05-desktop/`.
5. **Network explorer** · topology workspace, inspector, controls and playback together.
   - [x] Keep the full topology canvas and device inspector together; verify department filtering, selected-device details, zoom, fit and reset.
   - [x] Place the modeled trace/playback panel and session link failure controls side-by-side immediately after the topology. Show the authoritative route summary before the longer playback details and keep playback buttons on one line.
   - [x] Verify live primary (cost 1), backup via link-33 (cost 101), unreachable, and restored primary routes against disposable PostgreSQL state. Confirm historical/current trace labels, link overlay revisions and route-highlighted playback.
   - [x] Capture the 1366×768 overview, inspector, primary, active playback, backup, unreachable and restored views plus full-page evidence in `docs/evidence/m05-desktop/`. Playwright confirms trace/failure panel placement and axe passes on the network states.
6. **Shared lab experience** · scenario, diagram, explanation, packet fields, changes, controls and progress.
   - [x] Fit useful player controls on laptop height; keep step selection, progress and transport above the diagram, with responsive stacking.
   - [x] Verify pause/resume, replay, focus, keyboard and reduced motion across all six lessons; focused playback tests pass.
   - [x] Capture VLAN and OSPF playback at 1366×768 and full page in `docs/evidence/m05-desktop/`; desktop review and axe pass.
7. **Individual labs** · complete and capture every lesson in sequence.
   - [x] VLAN switching: verified the untagged access-port frame, VLAN 10 grouping and the 802.1Q trunk frame on link-19; saved both states at 1366×768 and full page.
   - [x] DHCP DORA: verified Discover, Offer, Request and ACK movement with the backend-provided address and subnet fields; captured each step at 1366×768 and the full lesson.
   - [x] DNS and HTTP: verified DNS query/answer separately from the TCP HTTP GET; fixed packet-field label compression and captured both exchanges at 1366×768.
   - [x] FTP and email: captured the allowed active-FTP path, a staff ACL denial, SMTP submission and POP3 retrieval with the actual port fields.
   - [x] OSPF and Dijkstra: placed scenario-prioritized primary/backup link controls beside the OSPF player (`link-26`/`link-33` for Hospital, `link-28`/`link-34` for Fire) with all 7 controls accessible; verified Dijkstra relaxation/settled/predecessor steps, primary cost 1, backup cost 101, unreachable, restoration, core `link-30` outage, and `sim_time_s` invariance; saved 1366×768 and full-page evidence in `docs/evidence/m05-desktop/`.
   - [x] NAT/PAT and ACL: converted `Synthetic PAT table` to a responsive semantic table comparing `HStaff1` (`192.168.10.11:49152` → `203.0.113.1:40001`) and `HOp1` (`192.168.11.11:49152` → `203.0.113.1:40002`) with highlighted active overload/lookup/reverse states, improved `link-32` clearance between `ISP` and `Internet`, and verified staff ACL denial (`out · deny`) vs operations ACL permit (`out · permit`); saved 1366×768 and full-page evidence in `docs/evidence/m05-desktop/`.
8. **Analytics** · charts, denominators, readable metrics and department comparisons.
   - [x] Inspect populated and empty states: verified empty session (`0` incidents, `Unavailable` delivery rate and response time, `0` shares) and populated session (`1` resolved incident, `100%` delivery success, `15s` avg simulated response, all notification status counts visible).
   - [x] Preserve backend-derived filters and calculations: compacted desktop filter strip so the `summary-strip` KPIs sit above the fold at 1366×768, widened `.chart-row` labels to stop wrapping, verified UTC date/type/status filters, empty filtered cohorts (`Unavailable`), and `Clear filters`.
   - [x] Capture desktop state: saved `analytics-empty-1366x768.png`, `analytics-empty-full-page.png`, `analytics-populated-1366x768.png`, `analytics-populated-full-page.png`, `07-lab-index-*`, and `shared-shell-1366x768.png` under `docs/evidence/m05-desktop/`.

## Evidence and final gates

- [x] Save exact-viewport captures and targeted Playwright/axe results in `docs/evidence/m05-desktop/`.
- [x] Preserve 146 API, 12 Vitest, 14 database browser, five foundation browser and mobile regression coverage.
- [x] Re-run disposable PostgreSQL suite; compare snapshot and Packet Tracer hashes.
- [x] Refresh the local Graphify index, update `docs/M05.md`, `docs/DESIGN_ADAPTATION.md`, `docs/CTO_ISSUES.md`, `docs/ROADMAP.md`, `docs/CREATIVE_SKILL_REGISTRY.md` and `AImemory.md`.
- [x] Keep PR #7 in draft and obtain review before any merge or release.

## Deferred mobile refinements

Preserve current responsive rendering and existing 360/768 regression tests. Dedicated mobile interface changes are outside this milestone. Record new phone/tablet requests here for a later owner-prioritized task.

- Phone/tablet compact filter drawer or collapsible filter toggle for `/analytics` (`360px`/`768px` currently stack all four fields cleanly above metrics without horizontal overflow).
- Phone/tablet sticky or floating mini playback controls for long protocol lessons (`360px` stacks controls cleanly above the diagram today).
- Dedicated mobile touch-ergonomic review across `/labs/ospf` link priority groups and `.data-table-responsive` PAT table rows (`360px`/`768px` currently reflow with zero horizontal overflow).
