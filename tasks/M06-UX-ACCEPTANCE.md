# M06-UX acceptance criteria

Stack on 22b106205a1b6602128a3e564976105bc8bbdb89. Keep PR 8, the owner's database, ports and both snapshot copies unchanged.

- A. Reproduce on compiled assets with a migrated, separate PostgreSQL database. Health, ready and topology must return 200.
- B–D. Test the first visit, command, incident, session and analytics screens. Follow visible guidance through every acknowledgment, allocation and release. Show historical routes, capacity recovery and both clocks.
- E. At 360, 768, 1280, 1366, 1440 and 1920 px verify 36 devices and 34 links, fit on both axes, inspection, pan, zoom and reset.
- F–G. Measure marker coordinates and cable progress, pause, speed, resize, replay, invalidation, reduced motion and blocked stops. Confirm primary cost 1 and backup 101 without a simulation write.
- H. Run all six modeled lessons with instructions, per-step reasoning and outcomes.
- I–J. Run CI checks, database journeys, keyboard and axe checks. Save comparable screenshots, a student guide, build measurements and a fresh-browser readiness check. Keep loopback access running for owner review.

## Audit and reproduction · 15 December 2026

PRD A01–A06, U01–U05, D02, saved evidence for N01 and modeled examples for N02–N06. No native verification or D01 release claim. The initial fetch matched the requested SHA. During verification the deployment branch gained CTO-39 at `00530d8ec6a9f3e78a89a5c8c7dd380b8b49330d`. The private UX commit was reapplied on that base before publication, keeping its shared command guard. The new clock test originally reproduced a rejected click immediately after marking units responding. The combined guard now holds clock, reset and incident controls until refresh settles.

### First visit review

| Screen | First action and next action | What happens and why |
| --- | --- | --- |
| Home | Open command center for a drill or Network for routing. | The old invitation described a diagram. The new copy names both starting tasks. No dispatch reaches a real service. |
| Start, reset, expiry | Leave the seed blank, start, then use the session bar. Confirm a reset only to clear the exercise. Start again after expiry. | The isolated session keeps its own clock and failure settings. Advanced session identifiers now expand on demand. Waiting for a confirmed refresh avoids racing the next write. |
| Command center | Report fictional facts or generate a scenario, then open the incident. | Scoring determines severity and teams. The queue and department pools show whether responders are available. |
| Incident | Follow Next action, confirm each reply, reserve units, mark responding and resolve. | Hospital alone is insufficient for a four-team exercise. Delivery and acknowledgment use independent route checks. Cost, direction and revision stay visible. Details contain recorded cables and UTC times. |
| Network | Trace the default HTTP to HOp1 pair, then Play. Disable link-26 and recalculate. | Cost 1 changes to 101 through Police. Removing link-33 too prevents delivery. A changed input or revision suspends playback. |
| Lab index | Start with VLAN switching, then use Next or Play. | The six question-led links separate switching, naming, services, routing and access decisions. |
| VLAN | Compare local and cross-VLAN destinations. | A switch forwards locally. The router handles traffic between VLANs. |
| DHCP | Run HStaff1, then a DHCP-off client. | Discover, Offer, Request and ACK show why a lease needs confirmation. A disabled client makes no Discover. |
| DNS and HTTP | Resolve the example name, then follow the TCP handshake. | DNS supplies the destination before the web request. TCP DNS tests a different access decision. |
| FTP and email | Compare staff and operations, then SMTP and POP3. | Rules depend on the sender and service. File control and data differ, as do sending and retrieving mail. |
| OSPF | Inspect tentative distances, fail the uplink and recalculate. | Candidate evaluation updates the cheapest known costs. Only the selected route carries the example packet. |
| NAT, PAT and ACL | Check the inside local and global pairs, then compare staff and operations. | Translated ports distinguish replies. The modeled access decision explains which flows stop. |
| Analytics | Check resolved count, delivery attempts and average response. | Retries count as attempts. Elapsed simulation time differs from the real UTC filter and current reachability differs from historical evidence. |

### Evidence

- Original owner network image and [baseline](../docs/evidence/m06-ux/before-network.png) showed the top of the map well below navigation. A 461 px internal height faced 462 px of content on the laptop. [After](../docs/evidence/m06-ux/after-network.png), the complete fitted map spans y 408–748 at 1366×768. The screen-bottom checks for 1280, 1440, 1920, 768 and 360 measured 780, 880, 942, 971 and 766 px respectively. No fitted horizontal or vertical internal overflow. At 360 px choose a department or use the device selector for small labels.
- [Before Hospital](../docs/evidence/m06-ux/before-hospital.png), [after acknowledgment](../docs/evidence/m06-ux/after-hospital.png), [historical directions](../docs/evidence/m06-ux/after-history.png) and [persisted completion](../docs/evidence/m06-ux/after-resolved.png). The four-team run released one ambulance, one patrol, one fire engine and two rescue teams. The independent single-team run released one ambulance.
- [Before trace](../docs/evidence/m06-ux/before-trace.png) placed Play at y 904. [After trace](../docs/evidence/m06-ux/after-trace.png) places it at y 280. Play is explicit. At half speed, [frame one](../docs/evidence/m06-ux/motion-1.png), [two](../docs/evidence/m06-ux/motion-2.png) and [three](../docs/evidence/m06-ux/motion-3.png) sampled x 387.8, 478.7 and 578.5 in SVG coordinates. The dash offset on link-30 fell from 0.807 to 0 before link-26 reached 0.483. [Backup](../docs/evidence/m06-ux/motion-backup.png) followed link-33. [Both down](../docs/evidence/m06-ux/after-unreachable.png) had zero packet markers.
- Captures use synthetic sessions on the same-origin local server. The comparison frames precede consolidation of the pending-command guard. The combined build separately moved from x 89.7 to 140.2 over about 310 ms, stopped offscreen at x 147.8, resumed and had zero animations after reset. Chromium kept automation tabs visible in a direct switching attempt. The regression test therefore injects a visibility event and verifies pause. Check a physical background tab during owner review.
- Fresh Chromium returned 200 on root, direct Network and OSPF links, health, ready and topology. Unauthenticated session probes logged expected 401 console messages before creation. No unexpected failed requests or browser exceptions in the recorded walkthrough. Invalid CSRF and origin each returned 403 without changing session version. Removing the isolated browser cookie produced 401 and the new-session prompt. The API suite separately tests database expiry.
- For setup and shortcuts see the [student guide](../docs/USER_GUIDE.md). The four Playwright verification cases in the [test plan](../docs/TEST_PLAN.md) describe reproducible checks. This was an implementation walkthrough, not an independent usability study.

### Owner environment

The local user service `rescuenet-m06-ux` serves compiled Vite files and Flask in one loopback process at `http://127.0.0.1:4180`. The custom demo cookie keeps this exercise separate from development. The dedicated PostgreSQL 16.16 container and named volume use the same service name with loopback port 55480, database `rescuenet_ux`, migration 0004. The runtime role has schema usage and the application grants. Connection material remains outside Git. Flask's built-in server is for local acceptance only.

Run `~/.local/state/rescuenet-m06-ux/control start`, `~/.local/state/rescuenet-m06-ux/control restart` or `~/.local/state/rescuenet-m06-ux/control stop` on the owner machine. Stop preserves the volume. The launcher uses the linked checkout and existing Python virtual environment. It does not enable automatic startup on reboot. Verify at `http://127.0.0.1:4180/api/v1/ready`.

### Verification ledger

- Initial isolated baseline passed 161 pytest, 12 Vitest, 5 foundation and 14 database browser tests. The baseline DNS/HTTP motion sample recorded 73 distinct positions over 73 frames.
- Local UX regression run passed 161 pytest, 12 Vitest, 5 foundation and 17 database browser tests. The browser suite started before CTO-39 consolidation. Its DNS/HTTP sample recorded 74 distinct positions in 74 frames over 1.217 s with p95 interval 16.7 ms. This is one local sample, not a performance guarantee.
- On combined code `4613814` the owner server passed the three UX tests and the new CTO-39 regression together (4/4, overlapping coverage). npm audit, lint, typecheck, Vitest and build passed. The served assets matched the final default build byte for byte. Ruff, format, Python dependencies, snapshot equality and packet file integrity passed. Check the stacked PR for the full combined CI result.
- Remaining decisions belong to the owner and CTO. Verify background-tab behavior on the owner's browser and assess readability at preferred zoom. Native and hosted deployment acceptance are separate.
