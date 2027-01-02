# Command center and incident detail

Impeccable critique before refinements · **29/40**. The dock makes the next action easy to find. Team names, replies and route costs make this recognizably RescueNet. On a short laptop display a hidden heading made it easy to attribute a recorded reply to the next team in the dock.

## Findings and changes

| ID | Priority | Finding | Change |
| --- | --- | --- | --- |
| 1 | P2 | Replay controls began at y=87 underneath a dock ending at y=140 at 1366×768. At 1440 and 1920 the controls started at y=144 and 218. | Explicit replay reveals its heading with scroll clearance. Send leaves the workflow in place. |
| 2 | P2 | Submitting 101 left focus on Submit below the 768px fold. | Focus the first invalid field. |
| 3 | P2 | Four deliveries and four waiting notices crowded out the next step. | Group teams by outcome and keep failures separate. |
| 4 | P2 | Two analytics links competed after completion. | Keep one in the dock. |
| 5 | P2 | Disabling the Hospital link dropped keyboard focus. | Keep the initiating control focusable while guarding repeated requests. |
| 6 | P3 | “All 1 session incident(s)” made completion harder to read. | Use singular and plural wording. |

Moderate cognitive load. Clock increments, step selection and failure controls still take attention. Keep these secondary to the incident action. For a first-time student, check whether a projected reply identifies its sender. For keyboard users, check that focus follows errors. For demonstrators, check that completion has one obvious exit.

## Run details

Independent design review and detector review at 1366×768, 1440×900 and 1920×1080. The detector had no findings across 15 TSX files. On session entry screens it flagged the fixed skip link six times (visible on focus without shifting content) and Inter three times (approved by DESIGN.md). Twelve optical and alignment checks found no candidates there. Separate session-bound Chromium checks found the replay overlap and lost focus. See [replay](A2-after.png), [grouped notices](A1-after.png) and [completion](A5-after.png).

| Heuristic | Score / 4 | Next improvement by finding |
| --- | --- | --- |
| Status visibility | 3 | 1 |
| Real-world language | 3 | 6 |
| Control | 3 | 1, 5 |
| Consistency | 3 | 4 |
| Error prevention | 3 | 2 |
| Recognition | 3 | 1, 3 |
| Efficiency | 3 | 2, 4 |
| Minimalism | 2 | 3, 4 |
| Recovery | 3 | 2, 5 |
| Help | 3 | 1 |
