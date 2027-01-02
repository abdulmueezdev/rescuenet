# V2-M02-A · Flow and truth

Base 1a982fa includes #21 and #20. The [Aman report](../../V2_M01_R2_BEGINNER_REPORT.md) supplies the first six baseline images. The seventh is a frame from the controlled keyboard failure. New Chromium captures use compiled assets at 127.0.0.1:4197 and persistent local PostgreSQL. Example IDs and times differ across fresh profiles. [Independent design and detector reviews](critique.md) informed the final adjustments.

| Change | Before | After | What to check |
| --- | --- | --- | --- |
| A1 | [Send](A1-before.png) | [Send](A1-after.png) | The next confirmation stays on screen. Fire, Hospital and Rescue share a delivery notice. |
| A2 | [Reply](A2-before.png) | [Reply](A2-after.png) | The replay heading identifies the sender and recorded UTC time. The dark button advances the incident. |
| A3 | [Waiting](A3-before.png) | [Waiting](A3-after.png) | Fire is waiting for a reply. A separate test covers a confirmed team with zero free units. |
| A4 | [Failover](A4-before.png) | [Failover](A4-after.png) | Hospital switches from cost 1 to 101. Help chips explain the alternate route and cost. |
| A5 | [Closed queue](A5-before.png) | [Summary](A5-after.png) | The 36-device, 34-link summary opens [history](history.png) on request. |
| A6 | [Report](A6-before.png) | [Report](A6-after.png) | The location question and alert explanation are visible. [Session setup](advanced.png) hides the optional seed. |
| A7 | [Checking session](A7-before.jpeg) | [Ready to tab](A7-after.png) | Identical delayed session check. The test waits for the enabled control. |

## Mini Aman rerun

Browser-only walkthrough, 1366×768 with reduced motion and separate fresh contexts. This is a persona simulation by the implementation agent, with prior knowledge of the earlier report. It cannot substitute for independent student or owner acceptance. The three desktop automation gates run separately with motion allowed.

**S1 · Pass.** From [Home](home.png) I chose Report an emergency, started the demo and selected Fire, Hospital, two people and Active hazard. After Submit report, I sent the alerts and confirmed Fire, Hospital and Rescue. I allocated the units, marked them responding and [resolved the emergency](closed.png). I could see who needed to reply without scrolling back up.

**S3 · Partial.** I generated Medical small, opened the incident and went to Network before sending. Disabling Hospital uplink explained why messages could still arrive. I had to find and disable the Hospital to Police backup too. I returned to Command center, opened the medical incident and sent the message. [Restore](unreachable.png) took me to Network. I restored both links, reopened the incident, retried, [confirmed receipt](restored.png), allocated units, marked them responding and resolved. I could finish but had to hunt for the second connection.

**S7 · Pass with a hesitation.** I generated Medical small, opened it, sent and reloaded. I confirmed Hospital and chose Replay communication, then [Presentation mode](presentation.png) and Replay communication again. After leaving presentation I selected the earlier [Message to Hospital](recorded.png). The reply had a later number and time. Replaying either left Allocate required resources as the next step.

### Confusion log

0 means clear, 1 brief hesitation, 2 needed searching, 3 stuck.

| Step | What I tried | What I expected | What I saw | Score | Screen |
| --- | --- | --- | --- | --- | --- |
| S1.1 | Started a report | A form right away | “Start demo session” came first. I could leave “Advanced” closed. | 1 | [Start](advanced.png) |
| S1.2 | Sent the alerts | To know who was coming | “Waiting for reply” told me why no truck had left yet. | 0 | [Units](A3-after.png) |
| S3.1 | Turned off the Hospital connection | The message would stop | “Backup path took over” explained why it still worked. I had to search for “Hospital to Police backup”. | 2 | [Backup](A4-after.png) |
| S3.2 | Fixed the connections | A way back to my call | I went through “Command center” and “Next: Open medical incident” to find “Retry delivery to Hospital”. | 1 | [Recovery](restored.png) |
| S7.1 | Reloaded and confirmed | To see the answer | “Reply from Hospital” showed who answered. | 0 | [Reply](A2-after.png) |
| S7.2 | Opened “Presentation mode” | The reply would play right away | I still needed “Replay communication”. | 1 | [Presentation](presentation.png) |

## Reproduction and gates

- Run the web build, then the PostgreSQL browser project using the repository test harness. The three M02-A tests in [v2-m01-studio.spec.ts](../../../apps/web/tests/v2-m01-studio.spec.ts) check 1366×768, 1440×900 and 1920×1080. At each normal lifecycle stage they inspect focus, one visible primary action, its full rectangle and zero scroll before clicking. They cover the initial and completed queue, resolved detail, history expansion and replay clearance. The cancellation test checks Escape, focus after confirmation and absence of a mounted map.
- Fresh Chromium axe checks used WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags. Home, session start, report, invalid count, delivery, resources, closed detail, idle queue, history, backup, unreachable, recovery, reply, presentation and recorded delivery returned zero violations. The first Network scan caught “Power 0” differing from the accessible name. The corrected scan passed. Enter on Disable link-26 retained focus on Restore. Invalid count 101 returned focus to the field. With reduced motion, ten samples 70 ms apart gave one packet transform and zero animations. The database test also checks movement with normal motion.
- CTO-63 appeared on [main](https://github.com/abdulmueezdev/rescuenet/actions/runs/53188242593/attempts/1) and [#21](https://github.com/abdulmueezdev/rescuenet/actions/runs/53191074679/attempts/1). Unmodified local baseline passed 20/20 naturally. In a scratch copy, delaying the session request by 1200 ms immediately before tabbing to the guided path reproduced “Could not Tab to form.session-start-form button[type="submit"] within 40 presses”. The URL had changed but the form did not exist yet. The same delay passed after waiting for visibility and enablement. The test also waits for the dialog and dock focus, then tabs from the dock. No artificial delay or retries in the committed journey. Trace archives stay local because they contain browser session data.
- Repeat against the compiled launcher using a single-worker Playwright config with the web test directory, baseURL http://127.0.0.1:4197 and no managed web server. Run the keyboard journey with the flags below. Repeats are separate from the suite total.

```sh
# From apps/web with the compiled launcher already running
LOCAL_CONFIG=$(mktemp --suffix=.cjs)
printf 'module.exports={testDir:"%s/tests",workers:1,timeout:90000,use:{baseURL:"http://127.0.0.1:4197"}}\n' "$PWD" > "$LOCAL_CONFIG"
./node_modules/.bin/playwright test -c "$LOCAL_CONFIG" -g 'Keyboard-only journey' --repeat-each=20 --trace retain-on-failure --retries=0
```

[Keyboard results](keyboard.txt) include the original and delayed runs and the final 20/20 pass. The first complete database pass during development caught the dock taking focus when Escape dismissed cancellation. The final change preserves focus on Cancel incident for Escape and hands focus to the dock on successful cancellation.

## Tools and scope

Graphify 0.9.123 used a local web-source-only copy. Before editing, the query for NextActionCard, IncidentNetworkView and IncidentDetailPage used 344 nodes and 1,288 edges. After editing, `graphify update . --no-cluster` and a query for NextActionCard, IdleNetwork and LinkControls used 348 nodes and 1,329 edges. No raw topology files, environment files or graph output in the PR.

Ponytail and Chisle guided reuse of native details, existing buttons, TermChip, existing API data and the player. The supplied baseline-ui, antislop-ui, antislop-copywriting, fixing-accessibility, fixing-motion-performance and Chisle guides matched [the existing checksums](../../m00-skills.sha256). The local Ponytail guide has SHA-256 prefix 9badd22a32e1 and declares MIT. Static review replaced unavailable skillspector. The remaining guidance was read locally without executing installer scripts or redistributing guide content. No new runtime permissions or dependencies.

Impeccable 4.13.22 (Apache-2.0) used the project skill from #20 and a temporary pinned Linux engine 0.1.57, SHA-256 1517e176bb5c6ffe4cbec115daf160d5bb993fc612d3fba942ab873de1eb5f3a. The package came from the npm registry. Critique used local files and loopback pages with telemetry disabled. The snapshot and graph stayed local. Reticle was not wired into the app. Playwright supplied browser, network, focus, motion and axe observations.

[Local test ledger](tests.txt) · 232 unique passes. Keyboard repeats are separate.
