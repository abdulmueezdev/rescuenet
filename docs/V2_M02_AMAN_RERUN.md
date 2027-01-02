# RescueNet V2-M02 · Full Aman Re-Run & Desktop Pixel Re-Audit

**Simulated beginner acceptance gate: PASSED (7/7 unaided, 0 severe on fixed paths).** **Owner acceptance (`CTO-52`) remains OPEN** and is the next gate before any `v2-m02` tag or GSAP adoption.

Tested merged `main` at **`420e8458b876cb4bed1c823129229671615ef13f`** (after PRs [#23](https://github.com/abdulmueezdev/rescuenet/pull/23) `bcec082`, [#25](https://github.com/abdulmueezdev/rescuenet/pull/25) `a532e4f`, [#24](https://github.com/abdulmueezdev/rescuenet/pull/24) `3dc587a`, and [#22](https://github.com/abdulmueezdev/rescuenet/pull/22) `420e845`) compared against the [V2-M01-R2 baseline (`ada4a33`)](V2_M01_R2_BEGINNER_REPORT.md).

## Headline comparison vs V2-M01-R2

| Metric | R2 (`ada4a33`) | M02 (`420e845`) | Gate |
|---|---|---|---|
| Unaided journeys | 2 / 7 | **7 / 7** | `>= 6 / 7` **PASS** |
| Severe entries (score `3`) | 9 | **0** | `0` on fixed paths **PASS** |
| Total hesitations (score `1–3`) | 47 (13 mild, 25 search/guess, 9 severe) | **25** (21 mild, 4 search/guess, 0 severe) | Tracked |
| Clear moments (score `0`) | 2 | **24** | Tracked |
| HTML control pairs `< 8 px` (48 captures) | 591 | **0** | Fixed (`CTO-61`) |
| Small HTML targets `< 32 px` (48 captures) | 60 | **0** | Fixed (`CTO-61`) |
| SVG device pairs `< 8 px` (48 captures) | 63 | **59** (+21 clipped in zoomed pan) | Partial (`CTO-61`) |
| Send scroll jump (`scrollY`) | `0 → 2881–2966 px` | **`0 → 0 px`** (`400 → 400 px` pre-scrolled) | Fixed (`CTO-53`, `CTO-64`) |
| Idle network map height at zero active | 2,289 px (36-device SVG) | **219 px** (`0` SVG nodes, collapsed) | Fixed (`CTO-56`) |
| Repair deep-link `Restore` buttons | Below all 3 folds (`Trace` screen) | **Both above fold** at 1366/1440/1920 | Fixed (`CTO-54`) |
| Owner acceptance (`CTO-52`) | Failed ("still confusing") | **OPEN** (pending owner review) | Next gate |

## Phase 1 scroll diagnosis (`CTO-64` & `CTO-65`)

**Verdict B (real browser scroll-anchoring jump + Playwright retry artifact).**
- Baseline on `main @ bcec082`: `M02-A dock, single action and idle history` passed **30/30** locally (10x per width: `1366×768`, `1440×900`, `1920×1080`, `scrollY=0`).
- Raw `page.mouse.click` from `scrollY=0` stayed at `0` (**9/9**, 0 scroll events, 0 `scrollIntoView` calls).
- Exact reproduction of CI failure [53228796397](https://github.com/abdulmueezdev/rescuenet/actions/runs/53228796397) (`scrollY=351`) occurred 3/3 times through two chained mechanisms:
  1. Playwright `locator.click()` during the 170 ms `confirm-action` animation (`translateY(3px)`) failed stability checks and invoked `scrollIntoView({ block: 'start' })` on retry (`412.5 - 208 = 204.5 → 205 px` with `scroll-padding-top: 208 px`).
  2. Real-user browser CSS scroll anchoring (`overflow-anchor: auto`) on `.incident-workspace` jumped `+146 px` when `.state-success` mounted below the sticky dock (`205 → 351 px`; real-user `400 → 546 px` hiding `"WHAT CHANGED"` behind `dockBottom: 140`; `500 → 647 → 626`).
- Minimal fix ([PR #25](https://github.com/abdulmueezdev/rescuenet/pull/25), merged `a532e4f`): `.incident-workspace { overflow-anchor: none; }` eliminated every jump (`205 → 205`, `400 → 400` with `noticeTop: 149 >= dockBottom: 140` on fresh-browser smoke, `500 → 500`). Switched `M02-A dock` incident actions to raw-coordinate `clickStage`, preserved `scrollY===0`, and added 3-size `CTO-64` regressions (`30/30` pass).
- During PR #25 CI ([53238864323](https://github.com/abdulmueezdev/rescuenet/actions/runs/53238864323), attempt 1), `v2-m01-studio.spec.ts:93` exposed a pre-existing mount race from PR #23 (`CTO-65`: `activeCount` stays `null` while `GET /api/v1/analytics` settles). Fixed with `await expect(page.locator('.idle-network')).toBeVisible()` before the geometry read; PR #25 CI [53240781251](https://github.com/abdulmueezdev/rescuenet/actions/runs/53240781251) and `main` push [53241216353](https://github.com/abdulmueezdev/rescuenet/actions/runs/53241216353) both passed on attempt 1.

## Seven journeys

| Journey | R2 | M02 | What changed |
|---|---|---|---|
| S1 · Fire | No | **Yes** | Primary `"Report an emergency →"` above fold (`535–585` / `556–606` / `609–659`), seed tucked in `Advanced`, `"Where did it happen?"`, `scrollY=0` across all 7 transitions, `"DISPATCHING · AWAITING REPLY"` replaces premature shortage, clear [Resolved](evidence/v2-m02-rerun/1-resolved-1366.png) release summary. |
| S2 · Cancel a medical call | Yes | **Yes** | Pools return `4 / 4 available` and idle Command Center shows compact `Network summary` (`36 devices · 34 links`, `219 px` tall, `0` SVG nodes) with history collapsed ([2-closed-1366](evidence/v2-m02-rerun/2-closed-1366.png)). |
| S3 · Hospital outage | No | **Yes** | `"Next: Restore link in Network →"` lands on `"Repair connections"` with plain-English cable jobs, both `Restore` buttons above fold at 1366/1440/1920 (`scrollY=0`), and direct `"Back to incident"` ([3-restore-landing-1366](evidence/v2-m02-rerun/3-restore-landing-1366.png)). Retry delivers cleanly. |
| S4 · Hospital router | No | **Yes** | `HRouter` leads with plain-English role (`"Connects the Hospital team's computers to the rest of the network and passes their messages along."`); technical interfaces sit inside a disclosure ([4-hrouter-1366](evidence/v2-m02-rerun/4-hrouter-1366.png)). Zoomed pan row still sits below the fold (`10 px` visible). |
| S5 · DHCP | Yes (story only) | **Yes** | Plain-English opening for every DORA step ([5-discover-1366](evidence/v2-m02-rerun/5-discover-1366.png)). `PStaff1 · DHCP off` explains automatic requests are off and states the real Packet Tracer file stays unchanged ([5-off-1366](evidence/v2-m02-rerun/5-off-1366.png)), replacing `"native lab copy"`. |
| S6 · Two medical calls | No | **Yes** | Queue distinguishes `"South hall"` and `"North hall"` ([6-two-1366](evidence/v2-m02-rerun/6-two-1366.png)). Analytics shows `"Replies received: 4 · Messages delivered: 4 (0 awaiting reply)"` and zero-attempt `"— / No attempts yet"` ([6-totals-1366](evidence/v2-m02-rerun/6-totals-1366.png), [6-empty-analytics-1366](evidence/v2-m02-rerun/6-empty-analytics-1366.png)). CSV (`communication_detail`: 4/4 rows) and HTML (5/5 mentions) attribute both calls cleanly. |
| S7 · Reload and replay | No | **Yes** | Send keeps `scrollY=0` with dock pinned ([7-aftersend-1366](evidence/v2-m02-rerun/7-aftersend-1366.png)). Reload preserves state ([7-afterreload-1366](evidence/v2-m02-rerun/7-afterreload-1366.png)). Replay labels read `"Play replay"` / `"Reply from Hospital"` / UTC time ([7-workflow-1366](evidence/v2-m02-rerun/7-workflow-1366.png)). Presentation tells presenters to use `"Play all communications"` in viewport and restores focus on `Escape` ([7-present-1366](evidence/v2-m02-rerun/7-present-1366.png)). |

## Confusion diary (49 steps)

Scores · **0** clear, **1** mild pause, **2** searched or guessed, **3** lost place or could not answer. Total: **24 clear**, **21 mild**, **4 search/guess**, **0 severe** (vs R2: 2 clear, 13 mild, 25 search/guess, 9 severe).

### S1 · Fire

| Step | Action | What I saw | Score | Evidence |
|---|---|---|---|---|
| 1.1 | Home | `"Run a practice emergency or trace a packet between the four response teams."` Clear first half; packet tracing still sounds technical. | 1 | [1-home-1366](evidence/v2-m02-rerun/1-home-1366.png) |
| 1.2 | Find report | `"Report an emergency →"` is the primary black button above the fold at 1366 (`y=535–585`), 1440 (`556–606`), and 1920 (`609–659`). | 0 | [1-home-1366](evidence/v2-m02-rerun/1-home-1366.png) |
| 1.3 | Start session | Optional scenario seed is tucked inside `Advanced`. Single `"Start demo session"` button. | 0 | [1-start-1366](evidence/v2-m02-rerun/1-start-1366.png) |
| 1.4 | Choose Fire | Label now asks `"Where did it happen?"` instead of `"Site"`. | 0 | [1-fire-1366](evidence/v2-m02-rerun/1-fire-1366.png) |
| 1.5 | Choose risks | `"Immediate danger"` and `"Active hazard"` still lack short examples. | 1 | [1-fire-1366](evidence/v2-m02-rerun/1-fire-1366.png) |
| 1.6 | Send | `scrollY` stayed `0 → 0`. Sticky dock stayed at top (`y=399–531`) with green `"WHAT CHANGED"` directly below (`y=549`). | 0 | [1-aftersend-1366](evidence/v2-m02-rerun/1-aftersend-1366.png) |
| 1.7 | Check Fire | Shows `"DISPATCHING · AWAITING REPLY"` and `"Waiting for Fire, Hospital, Rescue to confirm receipt before allocating units."` No premature shortage. | 0 | [1-fire-wait-1366](evidence/v2-m02-rerun/1-fire-wait-1366.png) |
| 1.8 | Confirm 3 teams | `"Next: Confirm receipt from Fire →"` still sounds slightly like acting as the team, though clear enough to follow. | 1 | [1-fire-wait-1366](evidence/v2-m02-rerun/1-fire-wait-1366.png) |
| 1.9 | Reserve units | Form states `"Alerts notify the teams. You choose and send units in the next step."` Dock transitions cleanly to `DISPATCHING · ALLOCATE` (`scrollY=0`). | 0 | [1-allocated-1366](evidence/v2-m02-rerun/1-allocated-1366.png) |
| 1.10 | Resolve | `"Incident closed · RESOLVED · Released · Rescue · 1 Rescue team, Fire · 1 Fire engine, Hospital · 1 Ambulance."` Next action points to analytics. | 0 | [1-resolved-1366](evidence/v2-m02-rerun/1-resolved-1366.png) |

### S2 · Cancel a medical call

| Step | Action | What I saw | Score | Evidence |
|---|---|---|---|---|
| 2.1 | Pick Medical | Both `"Next: Open medical incident →"` and `"Open generated incident"` appear after generation. | 1 | [2-generated-1366](evidence/v2-m02-rerun/2-generated-1366.png) |
| 2.2 | Check ambulance count | Still returns to Command Center to read `4 / 4 available` pools. | 1 | [2-empty-1366](evidence/v2-m02-rerun/2-empty-1366.png) |
| 2.3 | Cancel | Cancellation notice confirms early stop and single unit release. | 0 | [2-cancel-1366](evidence/v2-m02-rerun/2-cancel-1366.png) |
| 2.4 | Closed idle state | `"Network summary · 36 devices · 34 links · All simulated links enabled"` (`219 px`, `0` SVG nodes) with `"Review network history"` collapsed. | 0 | [2-closed-1366](evidence/v2-m02-rerun/2-closed-1366.png) |

### S3 · Hospital outage & guided repair

| Step | Action | What I saw | Score | Evidence |
|---|---|---|---|---|
| 3.1 | Look before sending | `"Manage modeled links"` links out, though direct `/network` places route trace above cable cards. | 1 | [3-backup-1366](evidence/v2-m02-rerun/3-backup-1366.png) |
| 3.2 | Direct `/network` | Opening Network directly still leads with `"Source endpoint"`, `"Destination endpoint"`, `"Protocol"`, `"Mode"`, `"Trace modeled route"` above cable controls. | 2 | [3-backup-1366](evidence/v2-m02-rerun/3-backup-1366.png) |
| 3.3 | Disable first cable | Breaking `link-26` leaves the backup path active; discovering `link-33` on direct `/network` still requires experimentation. | 2 | [3-cut-1366](evidence/v2-m02-rerun/3-cut-1366.png) |
| 3.4 | Try second cable | `"Hospital to Police backup"` label still prompts a quick pause about Police impact. | 1 | [3-cut-1366](evidence/v2-m02-rerun/3-cut-1366.png) |
| 3.5 | Follow warning | `"Next: Restore link in Network →"` lands on `"Repair connections"` with `Restore link-26` (`320–364`) and `Restore link-33` (`404–448`) above fold at all 3 widths (`scrollY=0`). | 0 | [3-restore-landing-1366](evidence/v2-m02-rerun/3-restore-landing-1366.png) |
| 3.6 | Restore & return | Plain-English cable descriptions plus full-width `"Back to incident"` button return straight to the broken call. | 0 | [3-restore-landing-1366](evidence/v2-m02-rerun/3-restore-landing-1366.png) |
| 3.7 | Retry | `"Hospital retry #2 at topology rev 4: delivered."` clearly succeeded; `rev 4` next to retry `#2` still takes a moment. | 1 | [3-success-1366](evidence/v2-m02-rerun/3-success-1366.png) |

### S4 · Hospital router

| Step | Action | What I saw | Score | Evidence |
|---|---|---|---|---|
| 4.1 | Open map | Still requires `"Start demo session"` just to view the map. | 1 | [1-start-1366](evidence/v2-m02-rerun/1-start-1366.png) |
| 4.2 | Filter Hospital | `"Hospital"` filter still keeps shared `Power 0/3/5`, `CentralSwitch`, `CentralRouter`, `ISP`, and `Internet` nodes visible. | 1 | [4-hrouter-1366](evidence/v2-m02-rerun/4-hrouter-1366.png) |
| 4.3 | Read HRouter | `"Connects the Hospital team's computers to the rest of the network and passes their messages along."` Technical specs tucked under `"Saved interfaces and cables"`. | 0 | [4-hrouter-1366](evidence/v2-m02-rerun/4-hrouter-1366.png) |
| 4.4 | Zoom in | `Pan Left/Up/Down/Right` starts at `y=758 / 890 / 1070`, leaving only `10 px` visible above the initial fold at all three widths. | 2 | [4-pan-1366](evidence/v2-m02-rerun/4-pan-1366.png) |
| 4.5 | Resize/fit | `"Focus map"`, `"Hide inspector"`, `"Reset view"`, and `"Fit diagram"` still share one toolbar. | 1 | [4-hrouter-1366](evidence/v2-m02-rerun/4-hrouter-1366.png) |

### S5 · DHCP DORA

| Step | Action | What I saw | Score | Evidence |
|---|---|---|---|---|
| 5.1 | Choose lesson | `"Start with VLAN switching to follow a frame"` precedes cards, though `"How does a PC get its first address?"` is clear. | 1 | [5-entry-1366](evidence/v2-m02-rerun/5-entry-1366.png) |
| 5.2 | Pick computer | `"HStaff1"` and `"PStaff1 · DHCP off"` remain technical hostnames. | 1 | [5-discover-1366](evidence/v2-m02-rerun/5-discover-1366.png) |
| 5.3 | Discover | Plain opening: `"A new computer asks everyone nearby for an address so it can receive messages."` | 0 | [5-discover-1366](evidence/v2-m02-rerun/5-discover-1366.png) |
| 5.4 | Read diagram | Legend and host IDs (`Primary`, `Backup`, `HRouter`, `HSwitch`, `link-15`) still surround the diagram. | 1 | [5-discover-1366](evidence/v2-m02-rerun/5-discover-1366.png) |
| 5.5 | Offer | Plain opening explains proposing a spare address; secondary text still mentions `"ten excluded addresses"`. | 1 | [5-discover-1366](evidence/v2-m02-rerun/5-discover-1366.png) |
| 5.6 | Request | Plain opening: `"The new computer asks to use the address it was offered."` | 0 | [5-ack-1366](evidence/v2-m02-rerun/5-ack-1366.png) |
| 5.7 | ACK | Plain opening explains the temporary lease; secondary text still uses `"directed unicast"` and `"bound client"`. | 1 | [5-ack-1366](evidence/v2-m02-rerun/5-ack-1366.png) |
| 5.8 | Packet & frame | Technical disclosure keeps `192.168.10.0/24`, `UDP 67 → 68`, `VLAN 10`, `DNS`, `Gateway`, `Mask`. | 2 | [5-ack-1366](evidence/v2-m02-rerun/5-ack-1366.png) |
| 5.9 | `PStaff1 · DHCP off` | `"This computer does not ask for an address because automatic requests are off."` + `"No Discover"` + `"The real Packet Tracer file is separate and stays unchanged."` | 0 | [5-off-1366](evidence/v2-m02-rerun/5-off-1366.png) |

### S6 · Two medical calls & Analytics

| Step | Action | What I saw | Score | Evidence |
|---|---|---|---|---|
| 6.1 | Compare calls | Queue cards show `"South hall"` and `"North hall"` distinctly. | 0 | [6-two-1366](evidence/v2-m02-rerun/6-two-1366.png) |
| 6.2 | Check pools | `"Reachable"` and `"0 / 4 available"` still require separating connectivity from unit capacity. | 1 | [6-two-1366](evidence/v2-m02-rerun/6-two-1366.png) |
| 6.3 | Cohort filters | `"Cohort filters (UTC)"` and `"00:00:00Z inclusive"` still read formally. | 1 | [6-totals-1366](evidence/v2-m02-rerun/6-totals-1366.png) |
| 6.4 | Read metrics | `"Delivery success rate: 100% (4 delivered / 4 attempts (0 failed))"`, `"Replies received: 4 · Messages delivered: 4 (0 awaiting reply)"`, `"Avg simulated response: Unavailable — Starts once units are marked responding (2 not responding yet)."`, empty session `"— / No attempts yet"`. | 0 | [6-totals-1366](evidence/v2-m02-rerun/6-totals-1366.png) · [6-empty-analytics-1366](evidence/v2-m02-rerun/6-empty-analytics-1366.png) |
| 6.5 | CSV export | `communication_detail` section attributes `North hall` (`4` rows) and `South hall` (`4` rows) with `incident_id` and `incident_short_id`. | 0 | [two-incidents-analytics.csv](evidence/v2-m02-rerun/two-incidents-analytics.csv) |
| 6.6 | Charts | `"Blocked by ACL"` remains technical terminology. | 1 | [6-totals-1366](evidence/v2-m02-rerun/6-totals-1366.png) |
| 6.7 | Session HTML | Attributes `North hall` (`5` mentions) and `South hall` (`5` mentions) cleanly across communications. | 0 | [two-incidents-session-report.html](evidence/v2-m02-rerun/two-incidents-session-report.html) |

### S7 · Reload, presentation & replay

| Step | Action | What I saw | Score | Evidence |
|---|---|---|---|---|
| 7.1 | Send | `scrollY` stayed `0 → 0`; dock pinned at top with `"Next: Confirm receipt from Hospital →"`. | 0 | [7-aftersend-1366](evidence/v2-m02-rerun/7-aftersend-1366.png) |
| 7.2 | Find next job | Replay controls explicitly labelled `"Previous replay step"`, `"Play replay"`, `"Replay step"`, `"Restart replay"` — distinct from the incident dock. | 0 | [7-workflow-1366](evidence/v2-m02-rerun/7-workflow-1366.png) |
| 7.3 | Reload | State preserved; `"Waiting for Hospital to confirm receipt before allocating units."` | 0 | [7-afterreload-1366](evidence/v2-m02-rerun/7-afterreload-1366.png) |
| 7.4 | Present | `"Choose Play all communications to watch recorded messages and replies without sending another alert."` Button inside viewport; `Escape` restores focus to `"Presentation mode"`. | 0 | [7-present-1366](evidence/v2-m02-rerun/7-present-1366.png) |
| 7.5 | Play message | `"HTTP"` and `"HOp1"` remain host IDs, though plain wording clarifies direction. | 1 | [7-workflow-1366](evidence/v2-m02-rerun/7-workflow-1366.png) |
| 7.6 | Replay reply | `"Recorded communication · Reply from Hospital · 2027-01-02 04:13:06 UTC · Acknowledged · Revision 0"`, `"Passing the message along · HOp1 → HSwitch"`. | 0 | [7-workflow-1366](evidence/v2-m02-rerun/7-workflow-1366.png) |
| 7.7 | Time display | `"Simulated time: 0s"` stays at 0 unless manually stepped (`+5s`–`+60s`), beside advancing UTC `"Recorded"` timestamps. | 1 | [7-workflow-1366](evidence/v2-m02-rerun/7-workflow-1366.png) |

## Remaining confusions ranked (non-blocking)

1. **Zoomed map pan controls sit below the fold** (`y=758/890/1070`, `10 px` visible at all 3 widths; `CTO-61`).
2. **Direct `/network` cable hunting** still shows route-trace fields above cable toggles, and breaking one Hospital link leaves the backup active without flagging the second cable up front. (The guided repair deep-link from an unreachable incident is completely clear.)
3. **Dense technical vocabulary in DHCP `Packet & frame` and secondary lines** (`UDP 67 → 68`, `VLAN 10`, `directed unicast`, `bound client`, `ten excluded addresses`).
4. **Hospital map filter still displays shared core/utility nodes** (`Power 0/3/5`, `CentralSwitch`, `CentralRouter`, `ISP`, `Internet`).
5. **Minor phrasing pauses:** `"Simulated time: 0s"` vs UTC timestamps, `"Cohort filters (UTC)"`, `"Blocked by ACL"`, `"Reachable"` alongside `"0 / 4 available"`, `rev 4` beside retry `#2`, duplicate `"Next: Open medical incident →"` + `"Open generated incident"`, and `"Confirm receipt from <Team> →"` phrasing.

## Desktop pixel re-audit (`P1`–`P4`)

Exact R2 methodology: 16 states × 3 widths (`1366×768`, `1440×900`, `1920×1080`) = **48 captures**, shortest edge distance rounded to 2 decimals (`< 8 px`), visible non-SVG target min dimension (`< 32 px`), closed `<details>` / hidden elements excluded via `el.checkVisibility()`. Attachments: [pairs.csv](evidence/v2-m02-rerun/pairs.csv) · [targets.csv](evidence/v2-m02-rerun/targets.csv) · [cards.csv](evidence/v2-m02-rerun/cards.csv).

- **P1 · Idle map:** At zero active after cancelling a call (`closed`, 1366), `.idle-network` is **219 px** tall (`y=2375` in `2503 px` `main`), **`0` SVG nodes** (R2 was `2,289 px` in `4,032 px`). On pristine `empty` (`1366`), `.idle-network` is **99 px** tall (`y=1307`).
- **P2 · Control spacing & targets (48 captures):**
  - **HTML control pairs `< 8 px`:** **`0`** (down from **`591`** in R2).
  - **Small HTML targets `< 32 px`:** **`0`** (down from **`60`** in R2; `targets.csv` contains header only).
  - **SVG device pairs `< 8 px`:** **`59`** (`explore`: `16/16/16`; `pan`: `3/3/5`; down from `63` in R2) plus `21` clipped `pan` comparisons (`7/8/6`).
- **P3 · Scroll, fold placement, and alignment:**
  - Send jump (`S1` & `S7`): **`0 → 0 px`** across all 7 S1 lifecycle steps; pre-scrolled `scrollY=400` Send stayed at **`400`** with `WHAT CHANGED` at `noticeTop=149 >= dockBottom=140` (Phase 3 smoke).
  - Guided repair deep-link (`S3`): `Restore link-26` at `320–364` / `322–366` / `322–366`; `Restore link-33` at `404–448` / `406–450` / `406–450` (both inside viewport, `scrollY=0` at all 3 sizes).
  - Zoomed map pan row (`S4`): `Pan Left` starts at `758` / `890` / `1070` (`10 px` visible above initial fold — unchanged from R2).
- **P4 · Layout metrics (1366):** `landing` `main` height `1465 px` with primary button at `535–585`; `detail` `next-action-card` `132 px` (`12×18` padding), `state-success` `129 px` (`16×18` padding), `player` `665 px`; `totals` `main` height `2018 px`.

## Evidence boundaries

- Simulated role-play walkthrough, not a study with recruited first-time students. Prior engineering context cannot be erased completely.
- Executed against locally compiled production Vite assets + Flask + persistent PostgreSQL (`schema=0004`, isolated `127.0.0.1:4198` / `5458`, stopped cleanly afterward). Zero cloud provider writes, `$0` spend, no production deploy.
- Desktop-only scope (`1366×768` primary, `1440×900` and `1920×1080` spot checks). Mobile was out of scope.
- `pairs.csv`, `targets.csv`, and `cards.csv` capture the 16 canonical states — not every possible open menu, animation frame, or browser setting.
- **No `v2-m02` tag created, no GSAP adopted, spike PR #19 (`ba89949`) remains open draft.** Owner acceptance (`CTO-52`) is the next gate.
