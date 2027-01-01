# M05-D · Desktop Completion Review

Date: 15 December 2026 · Branch: `feat/m05-interactive-network-labs` · Stacked draft: [PR #7](https://github.com/abdulmueezdev/rescuenet/pull/7) (targeting `feat/m04-command-center` at `7889dc58444b0f776d1e06b6e40af6ab4cf1fea6`; accepted `main` remains `16239f97ee606d4ccf7143cfe565598f7871d209`).

## Scope and handover continuity

Codex completed Stages 1 through 7.4 and began Stage 7.5 (`ospf`) before hitting its usage limit at remote head `d70f66359366b3b3cd6a715df801f80726659058`. Google Antigravity recovered the uncommitted OSPF edits (`Labs.tsx`, `labs.css`, `LinkControls.tsx`, `desktop-review.spec.ts`) and four OSPF screenshots, completed Stage 7.5 (`3c287cd`), completed Stage 7.6 NAT/PAT and ACL (`b13cf5d`), completed Stage 8 Analytics (`7cf1698`), and ran the full regression and integrity gates below.

No database migrations, new runtime dependencies, production deployments, native Packet Tracer claims (`runtime_verified: false`), or edits to `cnproject.pkt` or `topology.snapshot.json` were introduced.

## Verified desktop viewports

All operational and educational routes (`/`, `/command`, `/incidents/:id`, `/network`, `/labs`, `/labs/ospf`, `/analytics`) passed zero horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`) in `desktop-review.spec.ts` across:

- `1366×768` (primary acceptance resolution)
- `1280×800`
- `1440×900`
- `1920×1080`

Existing responsive mobile and tablet checks at `360px` and `768px` (`foundation.spec.ts`, `database.spec.ts` Journey J, `labs.spec.ts`) were preserved and re-verified with zero horizontal overflow and zero axe WCAG 2.2 AA violations. Dedicated mobile redesign remains deferred outside M05-D.

## Stage-by-stage verification summary

1. **Shared desktop shell & landing page (`/`):** Preserved Slush palette (`#000000`, `#ffffff`, `#dceeff`, `#4da2ff`, `#55db9c`, `#e9ccff`, `#fb4903`, `#ffd731`, `#5c4ade`), Bowlby One hero wordmark, Inter functional typography, skip link, API health pill, and five verified walkthrough links (`/command`, `/network`, `/labs/ospf`, `/labs`, `/analytics`).
2. **Command center (`/command`):** Compacted desktop queue/departments/activity layout (`2×2` department status cards beside the queue, recent activity below queue), verified empty and active states, `Report emergency` dialog + `Escape`, seeded scenario generation (`Disaster critical`), status filters/clear, and `Reset session` `alertdialog`. Resolved **CTO-35** empty-session strict-mode locator race on duplicate `Report emergency` CTAs in Playwright specs (`database.spec.ts`, `labs.spec.ts`, `desktop-review.spec.ts`).
3. **Incident detail (`/incidents/:id`):** Verified side-by-side summary and operator workflow controls within `768px` laptop height across `classified`, `dispatched`, `acknowledged`, `allocated`, `responding` (`+15s` simulated clock step), and `resolved` states, including four historical delivery trace labels and single-release semantics.
4. **Network explorer (`/network`):** Verified 36-device / 34-link topology workspace, `HRouter` inspector, department filter, `Zoom in` / `Fit diagram` / `Reset view`, side-by-side route playback and link controls, primary cost `1`, `link-26` failure backup cost `101` via `link-33`, unreachable (`link-26` + `link-33`), and restoration.
5. **Shared lab player & Labs 7.1–7.4 (`/labs`, `vlan`, `dhcp`, `dns-http`, `ftp-email`):** Transport controls, step strip, and progress bar sit above the shared diagram across all six labs; keyboard arrows, Space play/pause, Replay, Focus view, and `prefers-reduced-motion` verified alongside VLAN untagged/802.1Q trunk (`link-19`), DHCP 4-step DORA, DNS query/answer vs HTTP GET, allowed active FTP, staff ACL denial, SMTP `:25`, and POP3 `:110`.
6. **OSPF & Dijkstra (`/labs/ospf`, Stage 7.5):** Scenario-prioritized primary and backup `LinkControls` (`link-26`/`link-33` for Hospital, `link-28`/`link-34` for Fire) render beside `Player` at `>= 1181px` while keeping all 7 link controls accessible and stacking cleanly below `1181px`. Refined `Diagram.tsx` long label sizing (`CentralRouter`, `CentralSwitch`) and updated `Labs.tsx` desktop/mobile instruction text. Verified Dijkstra candidate marker, settled/tentative states, predecessor tracking, illustrative (`1`) vs observed (`100`) costs, historical pause on link edits, explicit recalculation, core `link-30` unreachable/restore, Fire failover via `RRouter` (`link-34`), and `sim_time_s` invariance.
7. **NAT/PAT & ACL (`/labs/nat-acl`, Stage 7.6):** Converted `Synthetic PAT table` in `Player.tsx` / `labs.css` to a responsive semantic `.data-table` contrasting `HStaff1` (`192.168.10.11:49152` → `203.0.113.1:40001`) and `HOp1` (`192.168.11.11:49152` → `203.0.113.1:40002`) toward `8.8.8.8:80`, highlighting active `Overload added`, `Matched reply`, and `Reversed to client` rows; widened desktop `Internet` spacing in `Diagram.tsx` so `link-32` clears `ISP` and `Internet`. Verified `SERVER-ACCESS` ACL direction and transport fields for `staff` (`out · deny`, no packet marker) and `operations` (`out · permit`, `:21`).
8. **Analytics (`/analytics`, Stage 8):** Compacted `.analytics-intro`, `.analytics-workspace`, and desktop `.analytics-filter-form` (`>= 1081px`) so all four `summary-strip` metric cards sit above the fold at `1366×768`; widened `.chart-row` label column to `minmax(90px, 170px)` so `"Succeeded (delivered)"` stays single-line; surfaced full notification counts (`Ack`, `Delivered`, `Pending`, `Unreachable`, `Blocked`). Verified genuinely empty (`0` incidents, `Unavailable` rates/averages/shares) and populated (`15s` simulated response, `100%` delivery rate) states, UTC date/type/status filters, empty cohort recovery, and current session department scope separation (**CTO-36** resolved).

## Desktop evidence inventory (`docs/evidence/m05-desktop/`)

Every capture below was produced from a live production Vite build against loopback Flask and disposable PostgreSQL 16.16 and visually inspected:

| Area | Files (`docs/evidence/m05-desktop/`) | State / Viewport |
|---|---|---|
| Shared shell & Home | `shared-shell-1366x768.png`, `home-1366x768-viewport.png`, `home-full-page.png` | `1366×768` & full page, landing + nav shell |
| Command center | `command-empty-1366x768.png`, `command-empty-full-page.png`, `command-active-1366x768.png`, `command-active-full-page.png` | Empty queue & active `Disaster critical` |
| Incident detail | `incident-classified-*`, `incident-dispatched-*`, `incident-acknowledged-1366x768.png`, `incident-allocated-1366x768.png`, `incident-responding-1366x768.png`, `incident-resolved-*` | Full lifecycle (`11 / 11`, 4 traces, single release) |
| Network explorer | `network-overview-*`, `network-inspector-*`, `network-primary-*`, `network-active-playback-*`, `network-backup-*`, `network-unreachable-*`, `network-restored-*` | 36/34 overview, `HRouter`, primary `1`, backup `101`, unreachable, restored |
| Lab index & player | `07-lab-index-viewport-1366x768.png`, `07-lab-index-full-page.png`, `06-lab-vlan-*`, `06-lab-ospf-*` | `/labs` 6 cards + Stage 6 toolbar captures |
| Labs 7.1–7.4 | `07-vlan-*`, `07-dhcp-*`, `07-dns-*`, `07-ftp-*`, `07-email-*` | VLAN, 4-step DORA, DNS/HTTP, FTP/SMTP/POP3 |
| Lab 7.5 OSPF/Dijkstra | `07-ospf-dijkstra-viewport-1366x768.png`, `07-ospf-primary-viewport-1366x768.png`, `07-ospf-backup-cost101-viewport-1366x768.png`, `07-ospf-unreachable-viewport-1366x768.png`, `07-ospf-restored-viewport-1366x768.png`, `07-ospf-full-page.png` | Dijkstra step 2, primary cost 1, backup cost 101, unreachable, restored |
| Lab 7.6 NAT/PAT & ACL | `07-nat-pat-table-viewport-1366x768.png`, `07-nat-pat-full-page.png`, `07-nat-reverse-viewport-1366x768.png`, `07-nat-acl-staff-denied-viewport-1366x768.png`, `07-nat-acl-ops-permitted-viewport-1366x768.png` | 2-client PAT table, reverse translation, staff deny, ops permit |
| Analytics | `analytics-empty-1366x768.png`, `analytics-empty-full-page.png`, `analytics-populated-1366x768.png`, `analytics-populated-full-page.png` | Empty (`Unavailable`) & populated (`15s`, `100%`) |

## Accessibility, motion & performance notes

- `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`) ran across every desktop state and route in `desktop-review.spec.ts`, `foundation.spec.ts`, `database.spec.ts`, and `labs.spec.ts` with zero violations.
- Motion & keyboard tests in `labs.spec.ts` verify `ArrowLeft`/`ArrowRight`, `Space` play/pause, `r` replay, `Focus view`/`Escape`, `prefers-reduced-motion: reduce`, tab-hidden / offscreen pause, and `sim_time_s` invariance (`21`–`72` sampled frames in prior M05 `1.2s` RAF measurement, `p95 16.8 ms` unrecorded). No new synthetic FPS claim is made.
- **Deferred mobile items:** Phone (`360px`) and tablet (`768px`) layouts pass horizontal-overflow and axe regression checks; dedicated mobile ergonomics/refinement work (e.g., mobile compact filter drawer for Analytics or sticky playback controls on narrow viewports) remains explicitly out of M05-D scope.
