# V2-M02-B · Guided repair and plain explanations

The six pairs below show the compiled desktop app at 1366×768. The baseline was main `bcec082`, after #23. The revised run used fresh Chromium profiles, a dedicated launcher at 127.0.0.1:4198, reduced motion and persistent PostgreSQL. The examples use fictional incidents. IDs and timestamps vary. [Review findings and responses](critique.md) · [Browser gates](../../../apps/web/tests/v2-m02-b.spec.ts)

| Requirement | Before | After | What changed |
|---|---|---|---|
| B1 | [Restore landing](B1-before.png) | [Two broken cables](B1-after.png) | The incident selects the broken connections. Each row explains the cable. After [repair](repaired.png), Back to incident leads to the original call and [successful retry](delivered.png). |
| B2 | [Hospital router](B2-before.png) | [Its job](B2-after.png) | The inspector explains what the machine does. [Saved interfaces and cables](interfaces.png) holds the model and port details. |
| B3 | [Home](B3-before.png) | [Home](B3-after.png) | Report an emergency opens the report flow directly. The other two entry points are secondary. |
| B4 | [Lesson controls](B4-before.png) | [Lesson controls](B4-after.png) | Compare the numbered steps, playback and zoom buttons. [Measurements](spacing.csv) cover all three sizes. |
| B5 | [Discover](B5-before.png) | [Discover](B5-after.png) | A question about an address comes first. The [off state](off.png) identifies HStaff1 as the next choice and explains that the Packet Tracer file is separate. |
| B6 | [Presentation](B6-before.png) | [Presentation](B6-after.png) | The heading explains replay and puts Play all communications within reach. The two pictures show different events in the same exercise. |

## Mini Aman rerun

I used only the visible browser controls during these tasks. This is an implementation agent role-playing a beginner with prior familiarity. The owner gate remains separate. Scores range from 0 for clear to 3 for unable to continue or explain.

**S3 — Pass for repair.** Home → Open command center → Start demo session → Generate Medical small → Open medical incident. I went to Network before sending and disabled Hospital uplink and Hospital to Police backup. I went through Command center to send. Next: Restore link in Network took me straight to both connections. I pressed Restore on the two rows without scrolling or searching. Back to incident returned to the same call. I retried and saw Confirm receipt from Hospital. The message could get through again.

**S4 — Pass.** Home → Network → Start demo session → Hospital. The inspector selected HRouter. It takes messages from the Hospital team's computers to the rest of the network. I could explain that before opening Saved interfaces and cables. I zoomed in and used Fit diagram to get my bearings.

**S5 — Pass.** Home → Protocol labs → DHCP DORA → Start demo session → Next three times. A computer asks for an address, someone offers one, the computer asks to use it and the reply says yes for a limited time. I picked PStaff1 with automatic requests off. I could pick HStaff1 to try again. This exercise leaves the real file alone.

### Confusion log

| Step | Action | Expected | What I saw | Score | Picture |
|---|---|---|---|---|---|
| 3.1 | Set up the outage | One cable would stop delivery. | “Hospital to Police backup” gave me another path to turn off. I still had to find the controls on the regular Network page. | 1 | [Network](B1-before.png) |
| 3.2 | Followed “Next: Restore link in Network” | The broken parts | “Repair connections” showed both cables and what each one did. | 0 | [Repair](B1-after.png) |
| 3.3 | Fixed both and returned | My original call | “Back to incident” took me to “Retry delivery to Hospital”. After retry I could confirm receipt. | 0 | [Delivered](delivered.png) |
| 4.1 | Selected Hospital | What HRouter does | “Connects the Hospital team's computers to the rest of the network and passes their messages along.” | 0 | [Job](B2-after.png) |
| 4.2 | Opened extra details | Names of the plugs | “GigabitEthernet0/0.10” is still hard to read. I could close it and keep the explanation. | 1 | [Details](interfaces.png) |
| 5.1 | Followed the four messages | Why the computer needs an address | “A new computer asks everyone nearby for an address so it can receive messages.” The next three answers made sense. | 0 | [Discover](B5-after.png) |
| 5.2 | Chose PStaff1 | How to start again | “Choose HStaff1 to see how this simulator models DHCP.” I knew which computer to pick. | 0 | [Off](off.png) |

## Measurement boundaries

The [original audit](../../V2_M01_R2_BEGINNER_REPORT.md#p2--controls) counted repeated observations. Its 591 pairs and 60 small boxes included a different mix of states and Analytics. This run excludes Analytics. It measures 14 states at each size, including the report dialog, two open incidents, Fire dispatch, reply, presentation, fitted and zoomed explorer, repair, DHCP and focused playback. Only the foreground is measured for modal and focused views. The normal inline network dialog does not exclude the surrounding incident controls.

Each visible HTML control, including disabled controls and checkbox squares, needs both dimensions at least 32 CSS pixels and at least 8 pixels of shortest edge distance from unrelated controls. The test compares rectangles including diagonals and rounds distances to two decimals as in the original audit. It excludes nested pairs, hidden controls and the unfocused skip link. The SVG column counts close pairs involving a device group, including clipped comparisons while zoomed. These rectangles include the selection ring. They are outside the control gate. PC labels were lifted slightly and status badges widened. No change to network data.

The lifecycle regression now clicks each measured button center directly. Playwright's automatic scrolling sometimes moved the page before Send, even with the button fully visible. Browser instrumentation observed an offset of 205 before the click and 351 after the notice appeared. Direct clicks preserved the zero-scroll check. The three sizes passed three consecutive runs each without retries.

## Verification and skill record

Graphify 0.9.123 queried NetworkPage, LinkControls, Player, HomePage and IncidentDetailPage on the local web source graph (348 nodes and 1,329 edges). After structural edits, `graphify update . --no-cluster` produced 357 nodes and 1,357 edges. A second query located deviceJob and plainStep beside their consumers. The graph excludes raw project files and secrets.

Ponytail and Chisle guided reuse of the existing session mutation, backend costs, native disclosure controls, glossary chips and CSS tokens. The supplied baseline-ui, antislop-ui, antislop-copywriting and fixing-accessibility guides informed hierarchy, labels, hit areas and keyboard focus. The same local guides and pinned tools as [M02-A](../v2-m02-a/README.md#tools-and-scope) were used. Impeccable 4.13.22 ran its [two independent assessments](critique.md) using the local project skill and reviewed engine. DESIGN.md remains the visual reference. Static review covered the local guidance because skillspector was absent. No new installs, privileges, skill content redistribution or external design uploads. Graph and critique storage were local. Reticle was not wired into the app. Playwright checked browser interactions and the compiled assets.

Axe reported no violations using WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags on Home, both repair states, delivered detail, presentation, Hospital inspector with facts closed and open, DHCP Discover and Offer, and the disabled computer. The existing reduced-motion and responsive guards remain part of the suite.

[Final test output](verification.txt) · 259 tests passed in one local sequence. Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run e2e` in apps/web, then `python scripts/test_postgres.py` from the repository root with the Python environment active. The first map-fit check caught a four-pixel increase caused by applying the control gap to ordinary field labels. Restoring the label spacing preserved the existing 360 and 768 checks. The final database run passed 31/31 without retries.
