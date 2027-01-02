# Guided repair and teaching screens

**Impeccable 4.13.22 · 29/40 before refinements.** The Home shortcut, role descriptions and cable repair panel help a student relate an emergency to the machines carrying the message. After each repair focus moves to the next broken cable and finally to Back to incident. The highest-risk moment came right after retry. A late focus change behind presentation could leave a keyboard user unable to exit.

## What needed work

| ID | Priority | Observation | Change |
|---|---|---|---|
| F1 | P1 | At all three sizes, opening presentation immediately after retry let the dock steal focus. Escape failed. | Guard dock focus while the presentation is active. Exercise immediate entry and Escape after retry. |
| F2 | P2 | Play all fell below the fold at 1366 and 1440 and clipped at 1920. | Move the existing control beside the orientation sentence. Check full containment. |
| F3 | P2 | “The first box” did not connect the explanation to the switch in the diagram. | Name the switch and explain the group check. |
| F4 | P2 | Restored cables disappeared without individual confirmation. | Name the restored connection and announce how many remain. |
| F5 | P2 | The red status badge lost letters from “LOW · DISPATCHING”. | Size the badge to its label and darken its fill. |

Moderate cognitive load. A student needs to recognize the right button, a presenter needs to reach it quickly and a keyboard user needs to return reliably. The routing lesson still offers up to ten numbered steps alongside cable controls. No redesign of that lesson was attempted.

## Independent assessments

A design review covered Home, repair, all six labs, the inspector and presentation. The second assessment used the local detector on eight changed TSX files. It returned no source findings. The 18 optical and alignment checks found no candidates. The 15 warnings covered Inter (approved by DESIGN.md) and the intentional skip link expanding on focus. URL scans reached Home and the Network and OSPF session gates. Separate browser sessions covered authenticated interactions. The browser checks caught F1 and F5. Both assessments flagged F2.

| Heuristic | Score / 4 | What would improve it |
|---|---|---|
| Status | 3 | F1, F4 |
| Real-world language | 3 | F3 |
| Control | 2 | F1 |
| Consistency | 3 | F3 |
| Prevention | 3 | F1 |
| Recognition | 3 | F2, F5 |
| Efficiency | 3 | F1 |
| Minimalism | 3 | F2 |
| Recovery | 3 | F4 |
| Help | 3 | F2 |
