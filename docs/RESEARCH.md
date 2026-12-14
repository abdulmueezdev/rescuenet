# Research and reference adoption register

Date 2026-12-15. Readme/description and public UI research, not a dependency security audit; no external repository code was executed or imported. Sources below are links for independent verification. GitHub connector public README requests were rejected; public web searches and browser tabs provided the evidence below. Installed repository search for RescueNet returned zero matches; no project repository was modified. Any actual integration requires a pinned ref, license and static + semantic skill audit. Source availability and versions may change.

| Reference | What was observed | Decision |
|---|---|---|
| [Graphify](https://github.com/Graphify-Labs/graphify) | Code/docs/schema knowledge graph, local AST parsing, Codex support | Required development navigation tool after audit; graph not application runtime. Generate after skeleton, query relevant nodes before large reads, refresh per changed module, record graph version/SHA. |
| [Ponytail](https://github.com/dietrichgebert/ponytail) | Agent efficiency discipline; Codex plugin present in repository | Required agent-side rule after audit; avoid needless code, use existing primitives. No promised token savings. |
| Chisle | User-provided guide describes YAGNI/context diet and bounded edits | Required agent-side discipline; verify actual local SKILL.md. Do not let concision remove tests or evidence. |
| [SeeCode](https://github.com/Aryanutkarsh/SeeCode) | JSON-driven animated diagrams, architecture/sequence/state/isometric, standalone export; MIT listed | Best optional documentation diagram generator; evaluate one spec and source trace, not app state authority. |
| [Anatomy](https://github.com/wheresryan22/anatomy) | Interactive isometric technical figures, SVG/WebGL, Codex supported, MIT listed | Candidate for one original network device/city cutaway after P0, not mandatory runtime. |
| [Teardown](https://github.com/elvarofficial/teardown) | Public browser README and [skill listing](https://www.skills.sh/elvarofficial/teardown/teardown) describe working machine with interactive cutaway and gauges | Inspiration for router/switch cutaway, optional; audit scripts/install/render and license before any reuse. |
| [Factory](https://github.com/AirsupHQ/factory-skill) | [Skill listing](https://www.skills.sh/airsuphq/factory-skill/factory) describes discrete-event factory model, readouts from simulation | Borrow principle of one real model driving visual states; no factory engine needed. Direct GitHub page inaccessible in web tool. |
| [Tinycharts](https://april-zhu.com/tinycharts) | Interactive statecharts in nine free styles / 28 total (browser tab also inspected); user says skill already installed | Use existing licensed local skill for one flow machine, timeline or annotated scene if fitting; original outputs, verify license/redistribution and free vs Pro rights; no pack commit. |
| [Anima](https://github.com/Garinmckayl/anima) | Biological interactive figures with one model, pause/reduced motion, provenance; MIT listed | Inspiration for source-labelled readouts and interaction; domain mismatch, do not import biology code. |
| [REA](https://github.com/morluto/rea) | Reverse-engineering toolkit (web and opened tab); not a UI component library | Not needed for MVP. If used, only inspect authorized local code or publicly observable UI behavior, no extraction of private components, proprietary assets, bypassing auth, or copying third-party site. |
| [Well-Kept Secrets](https://well-kept-secrets.vercel.app/#/what-runs-on-crypto/2) | User's open tab exposed course modules, current lesson 10 steps, replay, pause, fit, fullscreen, counters, step navigation, What changed/Insight panels, keyboard hints | Core interaction inspiration for protocol lab. Tab read is text/DOM context only, not a rendered screenshot or source-code inspection; visual review by Codex using normal browser access still required. Build original interface and artwork, no cloning. |
| [Cisco PT IPC help](https://tutorials.ptnetacad.net/help/default/ipc.htm) | ExApps extend Packet Tracer through IPC and .pta metadata | Optional local integration spike; supported API and actual installed runtime not validated. Never assume live cloud connectivity. |
| [Packet Tracer decoder format](https://github.com/jeamxn/cisco-pka-to-xml) | Documented .pkt XML storage format for newer PT versions | Independently decoded uploaded file offline with installed libgcrypt; authentication tag passed. Do not install decoder dependency or publish raw data. |
| [Hospital network reference A](https://github.com/Bevur/Enterprise-Networking-Design) | Published multi-branch lab describes VLAN, DHCP, OSPF, NAT, ACL | Compare verification approach; preserve user's topology, do not submit someone else's assignment. |
| [Hospital network reference B](https://github.com/Muammarhannan/Hospital-Network-Infrastructure) | Published PT hospital VLAN/SVI/DHCP/DNS/ACL design | Reference test methodology, not a project base. |
| [Flask on Vercel](https://vercel.com/docs/frameworks/backend/flask) | First-party Flask Python function deployment support; [guide](https://vercel.com/kb/guide/ship-a-flask-app-on-vercel) | Retain Flask, prototype actual deployment in preview; stateless requests and durable DB. |
| [Neon pooling](https://neon.com/docs/connect/connection-pooling) | Pooled DSN for concurrent serverless workloads, direct for migrations | Selected Postgres provider, pending user account/quotas; portable SQL schema and local Postgres fallback. |

## User-provided sources
- Project proposal screenshot: exact project title, emergency departments and required CN protocols. Team assignment supplied in chat adds Flask and frontend.
- `docs/reference/SLUSH-DESIGN-SOURCE.md`: 411 lines (source), original retained; new root DESIGN is explicit adaptation.
- `docs/reference/AI_ORCHESTRATOR_GUIDE.md`: 499 lines, Antigravity 2.0 specific paths and 15 skills. Local Codex discovery must verify actual skills and MCP availability; source is not proof they are registered in Codex.
- `cnproject.pkt`: source SHA in network audit and JSON. Saved topology extracted, no native runtime test.

## Adoption hierarchy
1. Own code and data first. React Flow and SVG satisfy P0. Use SeeCode for docs and Tinycharts/Anatomy for one scoped educational feature if worthwhile. Do not install every visual skill.
2. Audit new skills and scripts before execution: pin immutable ref, inspect SKILL.md, manifest and transitive dependencies, network/persistence/secret access, license, and output; use skill-inspector/SkillSpector if present. Avoid `curl | bash`, unreviewed `npx` latest, automated publishing, broad credentials, background daemons. Report APPROVE/CAUTION/REJECT with evidence. No external uploads without approval.
3. Graphify + Ponytail + Chisle operate on project-only context; never ingest .env, credentials, raw PT exports, paid skill files, user files outside scope or unrelated code. Build graph locally; query before broad reads; compare task-level token/context use only if actual measurement available.

## M00 observations on 2026-12-15

The source copies of DESIGN.md and the orchestration guide in docs/reference matched the root files byte for byte. The root design is the original Slush reference. Its component and color sections call for a black primary button while one example calls for white. The foundation uses black for the main action and white for secondary links, with the listed Bowlby One and Inter substitutes. The static safety notice stays readable without a moving marquee. Original beacon and Ethernet cable illustrations connect the emergency and networking themes. No source artwork was reused.

### Interaction study

Playwright opened the [course](https://well-kept-secrets.vercel.app/) and [lesson](https://well-kept-secrets.vercel.app/#/what-runs-on-crypto/2) in Chromium. The HTTP response was 200. These observations supersede the planning-stage tab notes.

- At 1440 px the course tree sits left of an approximately 804 × 496 SVG. A legend and ten selectable steps sit below it. The right panel pairs a short explanation with a list of additions. A separate checklist describes the lesson outcomes.
- Step 2 adds communicating objects to a city. Directional paths, message symbols, counters and an explicit list of changes connect traffic to the explanation. Right and left arrows changed the URL from step 2 to 3 and back. Space switched Pause to Play. R and 0 left the route intact. Replay and fit have keyboard hints. A distinct fit effect was not confirmed in the initial view.
- At 360 px the SVG measured 322 × 193. The navigation collapsed, progress and explanation stacked under the figure, and Back/Next remained available along the bottom. Full screen was hidden on desktop in this view. Its phone control switched to Exit full screen in the page without entering browser fullscreen.
- For M05, keep a single step index for annotations, active paths and the changed-state list. Name the next action, preserve the previous state for replay, and support pause, fit and reduced motion. Keep a text equivalent for small packet fields. These are design notes for review, not implemented controls.

### Candidate triage

Read-only review of upstream READMEs, license texts, file trees and selected manifests or builder code at the linked revisions. No candidate code was run. Performance judgments are qualitative. The decisions below apply to M00 only. Recheck transitive packages, scripts and outputs before future execution.

| Candidate | Capabilities and potential fit | License, permissions and decision |
|---|---|---|
| [SeeCode](https://github.com/Aryanutkarsh/SeeCode/tree/99252b42731e049fc1bbe093c4e508450750b0c7) | JSON-driven diagrams, interactive steps and exports. A static request trace could be documented outside React. | MIT, bundled fonts and encoders have separate terms. Node scripts produce files and exports may drive Chrome. CAUTION. First choice for a later docs-only trial. |
| [Anatomy](https://github.com/wheresryan22/anatomy/tree/1482e8469b0a9e0d8cc18ea2740a01423d29ae80) | Isometric SVG with optional WebGL. A router illustration could omit GPU effects. | MIT. Node builders write local pages. CAUTION. Defer one original cutaway until after core work. |
| [Teardown](https://github.com/elvarofficial/teardown/tree/a91262ac1109051e014662d42ecb0b7bc1f113b1) | A working machine, exploded parts and gauges in standalone HTML. Three.js and shaders add load and GPU work. | MIT. Setup installs packages and downloads Chromium. CAUTION. Defer in favor of a lighter SVG cutaway. |
| [Factory](https://github.com/AirsupHQ/factory-skill/tree/9fde7554e6a30e77ea1008dec08f2ba8d8d37f27) | A discrete-event simulation drives both readouts and a 3D view. Useful precedent for deriving dispatch views from events. | MIT including vendored Three.js with separate notice. Builder loads a JS specification and emits HTML. CAUTION. No second simulation engine. |
| [Anima](https://github.com/Garinmckayl/anima/tree/688e6b611868b8a87cb6146442fb5d8c0711d5af) | Model-driven, source-labelled interactive scientific figures. Transfer the pause and provenance ideas. | MIT. Builders write files and the document validator uses Ajv. CAUTION. Domain-specific runtime adds no required functionality. |
| [REA](https://github.com/morluto/rea/tree/8484551fbb1d00cafe77460425f727d003ccb4d3) | Artifact and runtime inspection tools, no presentation component. | MIT. Browser and subprocess capabilities exceed this reference study. REJECT for M00. Only normal public UI observation was needed. |
| [Tinycharts](https://april-zhu.com/tinycharts) | Nine illustrated statechart formats include timelines, process flows and annotated scenes. The guide excludes technical subjects. | Personal-use license with MIT portions. No pack redistribution, no assumption of Pro rights. CAUTION for personal local use. No templates, generated sheets or code in RescueNet. |
