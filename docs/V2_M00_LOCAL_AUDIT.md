# RescueNet V2-M00-A · Local takeover audit

1 January 2027 · Engineering review only · [Audit base](https://github.com/abdulmueezdev/rescuenet/commit/08c01a5802a4111dfce388bd1067fd6f8fc48ef1) · [55 fresh captures](evidence/v2-m00/)

**Baseline preserved.** The actual Group-2 archive matches the UX head. No code-vintage reason to repackage was found. Local startup passed. Cross-port isolation remains open. Owner acceptance, native Packet Tracer connectivity, release and deployment remain separate decisions. No product, test, memory, dependency, migration, snapshot or submission edits.

## Git and preservation

Origin `https://github.com/abdulmueezdev/rescuenet.git`. Both original checkouts fetched with `git fetch --all --prune`. Local and remote main were `16239f9`. [Inventory](evidence/v2-m00/inventory.txt) contains status, tracking branches, worktrees and 12 commits per checkout before the new branch. Both stash lists, `git status --short -uall` and `git log origin/<branch>..HEAD` were empty. During this audit another process switched the original checkout to `audit/v2-m00-infra` at `08c01a5`. Seven untracked infrastructure evidence files appeared there. A later check found that branch clean at `92309eebccd7ec724901134f8446f03bc1e4ab7b`, matching its upstream. The original deployment branch ref remains at `9ff457d`. UX remained clean throughout. This audit never switched, cleaned or committed in either checkout. No reconciliation.

| Checkout | Branch and SHA | Comparison |
|---|---|---|
| `$HOME/Downloads/CN PROJECT` | `feat/m06-deployment-readiness` · `9ff457d67696539378d013eaf229b2efe7d783ae` | Seven commits behind product, zero unique, matches own upstream |
| `$HOME/.codex/worktrees/m06-ux/rescuenet` | `feat/m06-ux-acceptance` · `08c01a5802a4111dfce388bd1067fd6f8fc48ef1` | Exact product and upstream match |
| `/tmp/rescuenet-v2-m00-local` | `audit/v2-m00-local` from `origin/feat/m06-ux-acceptance` | Worktree creation reported `08c01a5` before checks. Full `git rev-parse HEAD` confirmed before walkthrough. |

- Annotated `baseline/university-submission-v1` pushed. Remote tag object `fcfc3b99cda9c9ea9ca7871f1bcb41515a821916` peels to `08c01a5802a4111dfce388bd1067fd6f8fc48ef1`. No release.
- `git bundle create "$HOME/Downloads/rescuenet-baseline-20270101.bundle" --all` **before tagging and branching**. `git bundle verify` reported complete history. SHA-256 `f55e57bbba47ba1a1c4d690950f3ee92a0b1924a65ad05f447314fa7feef78eb`.
- `$HOME/Downloads/rescuenet-baseline-artifacts/SHA256SUMS` verified both copies with `sha256sum -c`. `cnproject.pkt` = `2bf38805c02801c3adcd8134d305d4dd4531776e737d99e37d3c0a85f6affd1d`. Same digest for original workspace, Downloads root `Cisco_File.pkt`, `RescueNet_Final_Submission/04_Packet_Tracer/Cisco_File.pkt` and the ZIP member. One canonical standalone copy preserved. No tracked PKT.
- `network/topology.snapshot.json` and `apps/api/data/topology.snapshot.json` both match expected `818ebc165dd9a0eb109a1d30a6cc11748b912ee0bc0538f55a5d12b206091fd9`. Saved configuration only, `runtime_verified=false`.

### Submission provenance

Requested `RescueNet_Final_Submission.zip` **MISSING**. Actual `RescueNet_Final_Submission_Group-2.zip` **PRESENT**, original and preserved SHA-256 `f9493293323f1b5a51064309ad870525d59f558a3cec7f5c519b658ae6b36a5d`. `unzip -l` counted 399 entries, 49,921,168 uncompressed bytes. Python `ZipFile.testzip()` found no corrupt member. No extraction over the workspace, rename or repack. Paths below are relative to `RescueNet_Final_Submission/`.

| Required item | Status | Evidence |
|---|---|---|
| Runnable source | PRESENT | All 316 files under `03_Source_Code/` compared byte-for-byte to UX checkout. Built and ran checkout. No independent clean-room ZIP install. |
| Packet Tracer | PRESENT | `04_Packet_Tracer/Cisco_File.pkt` |
| Startup | PRESENT | `scripts/run_local.sh`, `init_local_db.py`, `serve_local.py` under source |
| Dependencies | PRESENT | API requirements, web package.json and package-lock.json |
| Instructor report | PRESENT | `01_RescueNet_Project_Report.pdf` and HTML |
| Quick start | PRESENT | `00_START_HERE.md` and PDF |
| Demo guide | PRESENT | `02_Demonstration_Guide.md` and PDF |
| Screenshots | PRESENT | 25 PNGs under `05_Screenshots/` |
| Samples | PRESENT | `06_Sample_Reports/` with incident and session HTML and analytics CSV |

`unzip -p "$zip" "$member" | sha256sum` compared with `git show "$sha:$path" | sha256sum` after checking file existence. **Matches 08c01a5.**

| Source path | 9ff457d | Group-2 and 08c01a5 SHA-256 |
|---|---|---|
| `scripts/run_local.sh` | absent | `7962772024951659647fd2793ece269ac6141bf17e1ba5780331c8af82b97bbf` |
| `apps/web/src/features/analytics/csv.ts` | absent | `894e721ac82a07bc5ebe01456a967cd68a77fffad5a818937ed24d88ab0a8cf7` |
| `apps/web/src/features/analytics/AnalyticsPage.tsx` | `2ed3d4c2bf2ed5af0c6d690d01599f299c3a60fbcfd91dad4e0b83379169f2ef` | `5c59a539cbfd087f38cc450f92fab895a73b7fcfa893c7e9eef73b147f7c910b` |

## Runtime and isolation

Python 3.14.4 and Node v24.18.0 matched both pins. Reused existing original Python environment and copied UX node_modules into the audit checkout. No install or upgrade. `apps/api/rescuenet/domain.py` and live CSV agree on 4 ambulances, 4 patrols, 3 fire engines, 3 rescue teams. Running `network_model.build_physical_graph` on the snapshot returned 36 nodes, 34 links, 33 packet nodes. Power Distribution Device 0, 3 and 5 are display-only. This reconciles N01.

Reviewed all three startup scripts first. The initializer can rotate existing role passwords. Used a new named volume and container, with caller DB URLs unset, to keep all prior DBs separate. Reproduce from the audit checkout with installed dependencies and a free port.

```sh
unset DATABASE_URL MIGRATION_DATABASE_URL
RESCUENET_PORT=4180 RESCUENET_DB_PORT=5449 \
RESCUENET_DB_CONTAINER=rescuenet-v2-m00-db RESCUENET_DB_VOLUME=rescuenet-v2-m00-data \
"./scripts/run_local.sh" start
curl -sS "http://127.0.0.1:4180/api/v1/ready"
docker exec "rescuenet-v2-m00-db" psql -U postgres -d rescuenet_local -Atc "select version_num from alembic_version"
```

**PASS after shell restart.** Health, ready and topology returned 200. Ready exposes `data.status=ready`. SQL returned `0004`, matching `python -m alembic heads` and `db.py`. First launcher shell ended and a subsequent curl returned `curl: (7) Failed to connect to 127.0.0.1 port 4180 after 0 ms: Could not connect to server`. Keeping the parent shell active restored service with the same volume. No visible commit/build identifier found ([home](evidence/v2-m00/01-home.png), [command](evidence/v2-m00/03-command.png)). Session version and topology revision describe data. Served `index-ConZ9RAB.js` (455,490 bytes) and `index-Td4K3Q2Z.css` (47,067 bytes) matched dist via `curl` and `cmp`.

**Cookie isolation OPEN.** After Start demo session, Chromium context.cookies for both `http://127.0.0.1:4180/api/v1/session` and the same URL on 5173 returned the one host cookie `rescuenet`, Path `/api/v1`, SameSite Lax, HttpOnly true, Secure false. No cookie values saved. Both ports share that slot. Starting another session on the same host can replace it. Checked browser eligibility without sending an audit credential to dev. Separate profiles prevent interference during review. See `apps/api/rescuenet/sessions.py`.

## Baseline ledger

Commands ran from the audit root with `.venv/bin` first on PATH and loopback excluded from proxies. Web rows ran in `apps/web`. Times use command elapsed where measured or the tool's reported suite duration. No test edits, skips added or dependencies changed.

| Command | Result | Duration |
|---|---|---|
| `python -m pip check` | Environment failure, exit 1, see below | 85 ms |
| `python3 -m pip --python ".venv/bin/python" check` | No broken requirements found | 1.009 s |
| `python -m alembic heads` in `apps/api` | 0004 (head) | 1.552 s |
| `ruff check apps/api scripts` | All checks passed | 351 ms |
| `ruff format --check apps/api scripts` | 32 files already formatted | 14 ms monotonic repeat after wall clock went backwards |
| `npm audit --audit-level=high` | 0 vulnerabilities | 1.124 s |
| `npm run lint` | Biome checked 56 files | 477 ms |
| `npm run typecheck` | tsc --noEmit passed | 1.089 s |
| `npm test` | Vitest 16/16 in 3 files | 543 ms suite, 1.802 s command |
| `npm run build` | Vite 8.4.3, 181 modules, 16 MODULE_LEVEL_DIRECTIVE warnings on client directives | 994 ms build, 2.248 s command |
| `npm run e2e` | 5/5 foundation | 30.1 s suite, 32.138 s command |
| `python scripts/test_postgres.py` | PostgreSQL 160016 disposable, 161 API passed | 49.53 s |
| ↳ `npm run e2e -- --config playwright.database.config.ts` | 19/19 passed (10 database, 1 desktop review, 8 labs) | 3.7 min |

Initial environment error verbatim

```text
/tmp/rescuenet-v2-m00-local/.venv/bin/python: No module named pip
```

First two test shells ended with exit 143, without a test assertion or final browser summary. First run had `161 passed in 59.94s` and 10 completed browser passes. Second had `161 passed in 61.97s (0:01:01)` and one completed browser pass. Total durations unavailable. Stopped only these runs' abandoned test listeners and auto-removing tmpfs containers. Ran the same command as a bounded transient user job `rescuenet-v2-m00-test`. Totals count only the final run. The final combined command took 4 min 42.153 s wall time. Desktop review reported 1.6 min. The eight labs cases reported 6.5, 14.3, 13.0, 7.5, 1.8, 2.9, 4.5 and 3.4 seconds respectively. Across final runs, 161 API + 16 Vitest + 24 browser = 201 passed.

### Tools and trust boundaries

- Verified 15/15 supplied `<name>/SKILL.md` files using `sha256sum -c` against [m00-skills.sha256](m00-skills.sha256) at the supplied root, no drift. No project-local overrides found. Exact private roots reported separately to owner. `skillspector` unavailable. Manual review only, no scanner score. Skill-inspector and Chisle (license unspecified in guides), Ponytail (MIT, extra SHA-256 `9badd22a32e19cb884e46dfa8d3aae82bb81dfa5484105b8b4f0262df823a509`) are text only. APPROVE bounded review, reuse and minimal scope. No installation, persistent behavior, script access or data transfer from these guides.
- Graphify 0.9.123 Apache-2.0, CAUTION for optional installer and hosted functions. Checked wrapper, metadata, prior [M00 audit](M00.md), `graphify --version` and `graphify --help`. Used local CLI only. Archived only tracked `apps/api/rescuenet` and `apps/web/src` from HEAD to temporary graph input. `graphify update . --no-cluster` fell back to sequential extraction (parallel permission denied), 473 nodes and 1,720 edges. API index barrel yielded no symbols. `graphify explain IncidentNetworkView` identified its incident-detail import. `graphify query "network_model"` returned a truncated traversal, verified directly in source. Temporary local output only. No environment files, PKT, private guides, hosted graph, hooks or uploads.
- Reticle tools discoverable, SDK absent in product. No setup, push or verdict. Used pinned Playwright 1.63.0, axe and existing project tooling under the M00 dependency review. Docker socket access limited to audit setup, test execution and verification. Persistent volume `rescuenet-v2-m00-data` contains synthetic exercises. No existing database migrated. Network scope was local testing, registry audit metadata to npm and authorized GitHub operations. No browser state, environment files or database credentials committed.

## Walkthrough

Fresh Chromium contexts on compiled 4180, 1366×768 unless specified, before consulting either guide. This was an engineering walkthrough informed by task and test selectors. It cannot establish unaided owner acceptance. Two pre-session 401s on `/api/v1/session` and two combined console/page error events in each completed profile. No subsequent HTTP error observed. The first capture attempt checked the wrong region, producing `expect(locator).toContainText(expected) failed`, `Locator: locator('.player')`, `Expected substring: "101"`. Cost belongs to the modeled trace result. Repeated from a fresh context. This was a capture error outside the test suite.

1. [Home](evidence/v2-m00/01-home.png) → Open command center → [Start demo session](evidence/v2-m00/02-start.png) with blank seed → Report emergency → Medical, Hospital, 2 → Submit report. Incident network view is embedded. No separate open action needed.
2. Send emergency notifications → Acknowledge Hospital → Presentation mode → Escape → [Allocate required resources](evidence/v2-m00/13-allocated.png) → [Mark units responding and +15s](evidence/v2-m00/14-responding.png) → Resolve emergency → [reload](evidence/v2-m00/15-resolved.png) → Download incident report → Play all communications → reduced motion.
3. Opened `/network` directly. Trace modeled route → [primary 1](evidence/v2-m00/20-primary.png) → Disable link-26 → Recalculate → [backup 101](evidence/v2-m00/21-backup.png) → Disable link-33 → Recalculate → [unreachable](evidence/v2-m00/22-blocked.png). Opened `/command` → Generate Medical small → Open generated incident → Send emergency notifications → [failed](evidence/v2-m00/23-failure.png). Restored 26 and 33 under Network, reopened incident → [Retry Hospital delivery](evidence/v2-m00/24-retry.png) → acknowledge → allocate → Cancel incident → reload.
4. Opened `/command` → Download session report → Analytics → Download analytics CSV. One resolved and one cancelled. SQL grouped `allocations` with `events` by incident and filtered `event_type='allocation_released'`. Incidents `1a721ca6` and `a11195ff` each had one released ambulance and one release event. CSV restored 4/4, 4/4, 3/3, 3/3. The earlier interrupted capture's separate resolved incident also had one release.
5. [Lab index](evidence/v2-m00/31-labs.png) → each lesson → Next until disabled, with reduced motion. Each link pair shows an intermediate decision and final state.

| Lab | Decision | End |
|---|---|---|
| vlan | [Next](evidence/v2-m00/32-vlan.png) | [Final](evidence/v2-m00/33-vlan.png) |
| dhcp | [Next](evidence/v2-m00/32-dhcp.png) | [Final](evidence/v2-m00/33-dhcp.png) |
| dns-http | [Next](evidence/v2-m00/32-dns-http.png) | [Final](evidence/v2-m00/33-dns-http.png) |
| ftp-email | [Next](evidence/v2-m00/32-ftp-email.png) | [Final](evidence/v2-m00/33-ftp-email.png) |
| ospf | [Next](evidence/v2-m00/32-ospf.png) | [Final](evidence/v2-m00/33-ospf.png) |
| nat-acl | [Next](evidence/v2-m00/32-nat-acl.png) | [Final](evidence/v2-m00/33-nat-acl.png) |

6. Second clean exercise disabled link-26 before generating a medical incident. Dispatch → restore link → acknowledge → select original communication → Replay communication. Then Generate Disaster critical → switch to medical → Play all communications → switch back. No marker remained after switching. [Multi-team map](evidence/v2-m00/37-multi.png) · [queue](evidence/v2-m00/38-switch.png).

### M06-UX-R1 · 6A

Grades map to the seven [acceptance bullets](../tasks/M06-UX-ACCEPTANCE.md). COMPLETE indicates demonstrated behavior within stated coverage.

| Requirement | Grade | Evidence and limits |
|---|---|---|
| Integrated evidence | COMPLETE | Shared Diagram and Player, incident and command views. [Location, classification and 4 departments](evidence/v2-m00/37-multi.png), [reserved units](evidence/v2-m00/13-allocated.png), [disabled links and reachability](evidence/v2-m00/23-failure.png). 36/34 confirmed. |
| Honest lifecycle | COMPLETE | [Zero communications](evidence/v2-m00/06-classified.png), [delivery](evidence/v2-m00/09-delivered.png), [ack](evidence/v2-m00/11-confirmed.png), [resolved](evidence/v2-m00/15-resolved.png), [cancelled](evidence/v2-m00/27-persisted.png). Communication choices remain after closure. No allocation or terminal packet added. |
| Historical playback | COMPLETE | [Delivery rev 1](evidence/v2-m00/34-backup-delivery.png), [return rev 2](evidence/v2-m00/35-restored-ack.png), [replay rev 1](evidence/v2-m00/36-history.png). IncidentNetworkView loops cursors at 100 events and 50 incidents, matching incidents.py. labs/model.ts checks consecutive links and endpoints. Pagination beyond one page reviewed in source only. No reconstruction of historical disabled links from current overlay. |
| Interaction | COMPLETE | [Autoplay](evidence/v2-m00/07-forward.png), [sequential](evidence/v2-m00/17-replay.png), [presentation](evidence/v2-m00/12-presentation.png). Escape restored focus. Replay version 5 and clock 0s before and after, zero writes. Switching incident stopped motion. [Pause, Next and 0.5× speed](evidence/v2-m00/40-step.png) worked. [Reset during Play all](evidence/v2-m00/41-reset.png) left [no marker](evidence/v2-m00/42-empty.png). SessionGate keys its children on session ID and reset epoch. |
| Failure lesson | PARTIAL | [Backup](evidence/v2-m00/21-backup.png), [stop](evidence/v2-m00/23-failure.png), [retry](evidence/v2-m00/24-retry.png). Routing and recovery pass. Unreachable summary still labels the path “Primary or local” and offers contradictory guidance. |
| Reports and explanations | PARTIAL | [Incident](evidence/v2-m00/16-incident.png) and [session](evidence/v2-m00/29-session-report.png) retain physical links, direction, revision, clocks, outcomes, reservations/releases and topology. Session communication rows omit incident identity. Incident export depends on the diagram for required-team identification. |
| Acceptance matrix | COMPLETE | [360](evidence/v2-m00/19-fit-360.png), [768](evidence/v2-m00/19-fit-768.png), [1366](evidence/v2-m00/19-fit-1366.png), [1920](evidence/v2-m00/19-fit-1920.png), [reduced motion](evidence/v2-m00/18-reduced.png). The 19-test suite additionally covered 1280 and 1440 widths, keyboard, axe, marker and cable progress, reset, isolated profiles, recovery and expiry handling (injected 401, no real TTL wait). |

### Owner feedback grades

| ID | Grade | Observation |
|---|---|---|
| OF-01 | COMPLETE | [Command center](evidence/v2-m00/03-command.png) names reporting, scenarios and contacting departments. The main action is above the fold. Empty network view redundantly links to the current page. |
| OF-02 | COMPLETE | [Default](evidence/v2-m00/03-command.png) black primary, outlined white secondary, smaller blue counts. Report has pointer cursor, 1 px black border, lavender hover and [visible keyboard ring](evidence/v2-m00/39-focus.png). Blue scenario tiles are less distinct from counts. |
| OF-03 | PARTIAL | [Empty](evidence/v2-m00/04-density.png) and [populated](evidence/v2-m00/28-session.png). No overflowing auto/scroll Y containers under main in empty command or backup incident samples. Session and technical facts collapse. The map and player precede the queue or retry controls, pushing them several screens down. |
| OF-04 | COMPLETE | [Start](evidence/v2-m00/02-start.png) → [Report emergency](evidence/v2-m00/03-command.png) → [dialog](evidence/v2-m00/05-form.png). Plain verbs and a visible submit action. |
| OF-05 | PARTIAL | Open generated incident → [Next action](evidence/v2-m00/25-reserved.png) → [Cancel incident](evidence/v2-m00/26-cancelled.png). Immediate closure without a pre-action explanation of cancellation versus resolution. [Release persists](evidence/v2-m00/27-persisted.png) exactly once, verified in SQL. |
| OF-06 | PARTIAL | [Classified](evidence/v2-m00/06-classified.png) prompts send, [delivered](evidence/v2-m00/09-delivered.png) asks for confirmation and [confirmed](evidence/v2-m00/11-confirmed.png) prompts allocation. [Unreachable](evidence/v2-m00/23-failure.png) still asks to confirm a reply before route recovery. |
| OF-07 | COMPLETE | [1366×768](evidence/v2-m00/19-fit-1366.png) and [1920×1080](evidence/v2-m00/19-fit-1920.png). With no zoom, 36 node and 34 link boxes inside map bounds (1 px tolerance), zero internal overflow on both axes. Map bottoms 747.84 and 941.61 CSS px. Labels small on laptop. |
| OF-08 | COMPLETE | [Frame 1](evidence/v2-m00/07-forward.png) → [frame 2](evidence/v2-m00/08-forward.png). Black-edged yellow envelope on light background, 45.7 × 29.7 CSS px. Left edge sampled at x 142.95 then 228.14 before captures. [Reduced motion](evidence/v2-m00/18-reduced.png) retains steps and arrows. |
| OF-09 | PARTIAL | [Pool cards](evidence/v2-m00/04-density.png) expose VLAN, HRouter and HOp1. Banner uses ICMP reachability proxy without immediate definition. [Incident](evidence/v2-m00/09-delivered.png) separates route cost from time and explains router/switch roles. OSPF, DORA and NAT/PAT are primarily lesson terms. |
| OF-10 | COMPLETE | [Incident control](evidence/v2-m00/15-resolved.png) → `rescuenet-incident-1a721ca6.html`, [command control](evidence/v2-m00/28-session.png) → `rescuenet-session-report.html`, [Analytics](evidence/v2-m00/30-analytics.png) → `rescuenet-analytics.csv`. Rendered both HTML downloads and inspected CSV. See limits below. |
| OF-11 | PARTIAL | [User guide](USER_GUIDE.md) matches report, Hospital acknowledgment, [lab navigation](evidence/v2-m00/31-labs.png), failure controls and HTML downloads. [Demo guide](DEMONSTRATION_GUIDE.md) matches backup and retry but assumes 4180 while launcher defaults to 8080. Its preflight step 4 expects a marked map before any report ([actual empty state](evidence/v2-m00/03-command.png)). Neither covers Cancel incident or Download analytics CSV. |
| OF-12 | PARTIAL | Embedded view available after submission. Sub-feature verdicts follow. |
| Origin marker | COMPLETE | [Red site marker at Rescue](evidence/v2-m00/37-multi.png). The notification itself originates at HTTP. |
| Department highlighting | COMPLETE | [Four yellow markers](evidence/v2-m00/37-multi.png) distinguish required teams. |
| Forward delivery | COMPLETE | [HTTP → SSwitch](evidence/v2-m00/08-forward.png) begins the route to HOp1. |
| Return acknowledgment | PARTIAL | [HOp1 → HSwitch](evidence/v2-m00/10-return.png) and [HSwitch → HRouter](evidence/v2-m00/40-step.png) lead back to HTTP. Return title is correct but the green hop badge still reads “forward”. |
| Failure explanation | PARTIAL | [Stop at HTTP](evidence/v2-m00/23-failure.png), no false arrival. Path summary and next action conflict with failure. |
| Historical replay | COMPLETE | [Earlier backup](evidence/v2-m00/36-history.png) remains replayable after [restoration](evidence/v2-m00/35-restored-ack.png), with no session mutation. |

### CSV check

Actual download contained aggregate counts and department rows, no incident free text. Separately ran the exact `escapeCsvCell` body from `apps/web/src/features/analytics/csv.ts` in Node with TypeScript types stripped in memory. Inputs beginning with `=1+1`, `+1+1`, `-1+1`, `@SUM(1)`, tab or carriage return gained a leading apostrophe. `-2.5` remained numeric. Commas and double quotes were escaped. Leading LF before `=1` triggered CSV quoting only and leading space before `=1` was unchanged. These are potential hardening gaps if future fields accept arbitrary text. No spreadsheet execution or exploitable input demonstrated.

## Five priority findings

| Priority and status | Impact, source and expected behavior |
|---|---|
| 1 · High · OPEN · cookie collision | Same hostname across 5173 and 4180 shares session scope. Separate dev and acceptance cookies or hosts before same-profile testing. Requires runtime configuration and browser regression coverage. |
| 2 · High · OPEN · contradictory failure guidance | [Failure](evidence/v2-m00/23-failure.png). IncidentDetailPage.tsx counts every non-acknowledged notification as waiting. IncidentNetworkView.tsx renders every non-backup as primary/local. Show no path and prioritize restoration and retry before confirmation. |
| 3 · Medium · OPEN · report attribution | [Session export](evidence/v2-m00/29-session-report.png) combines two Hospital incidents. `communicationRows` omits incident ID, so attempts cannot be assigned unambiguously. Include an incident column and an explicit required-team list in incident HTML. |
| 4 · Medium · OPEN · direction terminology | [Return step](evidence/v2-m00/40-step.png) uses “forward” for hop forwarding inside return playback. Clarify hop operation versus message direction for a student audience. |
| 5 · Medium · OPEN · operator guidance | [Cancellation](evidence/v2-m00/25-reserved.png) and [CSV](evidence/v2-m00/30-analytics.png) are absent from the first-party guides. Explain release before cancellation, both exports and the launcher port override. |

Additional handoff risks include the exact missing ZIP filename, absent visible build ID and the runner's process lifetime. No fixes attempted. Preserve the Group-2 original. Review these findings with the owner before scheduling changes.


## Owner feedback checklist — source: owner handover via CTO, 2027-01-01

```text
OF-01 "The command center was difficult to understand."
  Check: from a fresh session, do headings, layout and guidance make the page's purpose
  and primary action identifiable without documentation? Note which cues exist.
OF-02 "Important buttons did not look clickable."
  Check: primary/secondary actions visually distinguishable from static labels/badges
  (fill/border, cursor, hover/focus states)? Screenshot in default, non-hover state.
OF-03 "The interface contained too much congested information."
  Check at 1366x768: nested scroll areas, card density, progressive disclosure; is the
  primary workflow reachable without hunting? Screenshot.
OF-04 "It was unclear how to report an emergency."
  Check: locate and open the report dialog from a fresh session; record click path and
  whether the entry point uses plain language.
OF-05 "It was unclear how to remove or cancel an incident."
  Check: locate cancel on an active incident without docs; does the UI explain cancel
  vs resolve and resource release? Verify resources released exactly once.
OF-06 "The next step in the incident lifecycle was not obvious."
  Check: at >=2 lifecycle stages, does the UI show an explicit next-action hint?
  Screenshots per stage.
OF-07 "The complete topology was difficult to see."
  Check: all devices/links visible within fitted bounds at 1366x768 AND 1920x1080
  without manual zoom. Screenshots.
OF-08 "Network animation was not sufficiently visible."
  Check: trigger dispatch; capture two frames at different marker positions proving
  visible movement along links; note marker size/contrast; verify reduced-motion path.
OF-09 "Technical terminology was difficult to understand."
  Check: scan command center + incident detail for unexplained jargon (OSPF, DORA,
  NAT/PAT, route cost vs elapsed time); are plain-language explanations present? List
  the worst remaining offenders if any.
OF-10 "Export functionality was unclear or missing."
  Check: discover analytics CSV export and incident/session HTML reports without docs;
  download both; confirm CSV formula-injection escaping. Evidence: controls screenshot
  + exported file names.
OF-11 "The owner needed an application guide."
  Check: USER_GUIDE.md / demonstration guide exist AND match the current UI (button
  names, paths), covering report, cancel, failure demo, labs, exports. List mismatches.
OF-12 "The owner wanted to demonstrate how incidents interact with the network."
  Check: from an incident, open the network view; grade each sub-feature separately:
  origin marker, department highlighting, forward delivery animation, return
  acknowledgment animation, failure explanation, historical replay. Screenshots.
```
