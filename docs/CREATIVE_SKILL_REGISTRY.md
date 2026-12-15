# RescueNet — Permanent Creative Skills, Visualization & MCP Registry

This permanent registry records all engineering skills, supplied Antigravity UI/engineering skills, creative/visualization repositories, and MCP integrations for RescueNet. Every future implementation agent **must** consult this file before beginning creative UI, animation, or visualization work (M04, M05, and beyond).

## Discovery Roots Inspected

- Supplied skill root: `/home/alucard/Documents/Antigraivty_Data/.agents/skills/` (spelling intentional; 15 installed skills)
- Claude skill root: `/home/alucard/.claude/skills/` (`tinycharts` installed; 38 files)
- Project-local `.agents/skills/`: `NOT PRESENT`
- Unrelated home directories were not recursively crawled.

---

## 1. Mandatory Engineering Efficiency Tools

| Tool / Skill | Source / Official URL | Audited Revision / Version | Local Status & Path | Permissions / Network / Dependencies | Intended Use & Milestone | Verdict |
|---|---|---|---|---|---|---|
| **Graphify** | `https://github.com/Graphify-Labs/graphify` | `0.9.123` | Installed: `/home/alucard/.local/bin/graphify` | Read workspace files; writes untracked `graphify-out/` (gitignored); must exclude `.pkt`, `.env`, secrets | Code-graph queries before inspection & refresh after edits (All milestones) | **APPROVE** |
| **Chisle** (`chisle`) | Local supplied skill (no upstream URL verified) | SHA-256 `3e1b35b1d04c91c25d4a0a4456406bd30087beed099824d9612aeab5f3f18f09` | Installed: `/home/alucard/Documents/Antigraivty_Data/.agents/skills/chisle/SKILL.md` | Prompt-only guide; no network/hooks | Bounded context, YAGNI, minimal edits, existing component reuse (All milestones) | **APPROVE** |
| **Ponytail** (`ponytail`) | `https://github.com/dietrichgebert/ponytail` (`raw.githubusercontent.com/.../c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md`) | `c01848810e995f356b91dfcf5d1d24fa8c5dda67` (text-only) | `NOT INSTALLED` locally (approved text-only rule) | Text-only reading guidance; plugin hooks NOT authorized | Avoid redundant abstractions/dependencies alongside Chisle (All milestones) | **APPROVE (Text-Only)** |

---

## 2. Complete Installed Antigravity Skill Catalog (15 Supplied Skills)

All 15 skills below are installed at `/home/alucard/Documents/Antigraivty_Data/.agents/skills/<name>/SKILL.md` and pinned by SHA-256 in `docs/m00-skills.sha256`. Upstream GitHub origin URLs for this local bundle are not independently established from file metadata (except `fixing-metadata` frontmatter `version: 1.0.1, license: MIT`; all others omit explicit license headers and are static instruction prompts).

| Skill | Local `SKILL.md` Path | `SKILL.md` SHA-256 | Permissions / Deps | Intended RescueNet Use & Milestone | Verdict |
|---|---|---|---|---|---|
| `skill-inspector` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/skill-inspector/SKILL.md` | `89ab1550769752ffbad782ee63fee3c345d546bded672adaac5fd03d2941aa84` | Static audit guidance; optional `skillspector` CLI | Third-party skill, repo, dependency & security audit (All) | **APPROVE** |
| `chisle` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/chisle/SKILL.md` | `3e1b35b1d04c91c25d4a0a4456406bd30087beed099824d9612aeab5f3f18f09` | Static prompt; zero runtime deps | Mandatory coding efficiency & YAGNI (All) | **APPROVE** |
| `antislop-code` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/antislop-code/SKILL.md` | `004933009d352710dcbea7817101d5c188474a442e3ece26a6e0c18d3223898f` | Static prompt; zero runtime deps | Maintainable code, minimal abstractions, invariant comments (All) | **APPROVE** |
| `baseline-ui` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/baseline-ui/SKILL.md` | `fea3322f36d58fdafafce2aef56e4556dd2ac7b20876b7dff7d8be7f25fa597f` | Static prompt; zero runtime deps | Accessible UI primitives, Tailwind, `h-dvh`, tabular nums (M04, M05) | **APPROVE** |
| `create-design-md` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/create-design-md/SKILL.md` | `adba4fa94a9ca0291811ac26405e8fe15c1a6375743a80971c6f895bb837eeed` | Static prompt; zero runtime deps | Deliberate `DESIGN.md` token reconciliation without silent drift (M04+) | **APPROVE** |
| `improve-ui` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/improve-ui/SKILL.md` | `fa2ac808f6d9dab7bb3620880b014d2c18e227e5b006102856038096e573e69a` | Static prompt; zero runtime deps | Visual drift inspection & grounded refinement plan before edits (M04, M05) | **APPROVE** |
| `antislop` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/antislop/SKILL.md` | `86f73b9947f7fc7601513855bec286e7c057f4298ac5dfc3e960d65eaeec12dc` | Static prompt; zero runtime deps | Human-crafted UI & avoidance of generic gradients/cards (M04, M05) | **APPROVE** |
| `antislop-ui` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/antislop-ui/SKILL.md` | `47d9892771253f544f7eb2e40af35fd5c31407dcd8c048183bbd1de5a00a4bbe` | Static prompt; zero runtime deps | Typography, hierarchy, spacing; root `DESIGN.md` wins on outlines/palette (M04, M05) | **APPROVE** |
| `antislop-human` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/antislop-human/SKILL.md` | `5bc7c8e56cc79a5154eabf32469fd9f95621ac0b0faa73acd5816d56aafd5868` | Static prompt; zero runtime deps | Readability, ergonomics, visible interaction states (M04, M05) | **APPROVE** |
| `antislop-layoutmobile` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/antislop-layoutmobile/SKILL.md` | `8613395a5109f637837f5c24f0ce5e58a96df1c2567a9f7666fcaecc47ff39cd` | Static prompt; zero runtime deps | Responsive layout, `>=44px` touch targets, zero horizontal overflow (M04, M05) | **APPROVE** |
| `antislop-copywriting` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/antislop-copywriting/SKILL.md` | `2434a6fb0603dea1e62d4c1968382def47af779bd0e43b2130edd49df41ba444` | Static prompt; zero runtime deps | Clear direct labels, explanations, errors, educational copy (M04, M05) | **APPROVE** |
| `fixing-accessibility` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/fixing-accessibility/SKILL.md` | `549261e8a53b53a1a20c0ddbf736821e5fc0876ad82eee76e0efab8e9ee9dadf` | Static prompt; zero runtime deps | Semantic controls, keyboard nav, focus, contrast, ARIA checks (M04, M05) | **APPROVE** |
| `fixing-motion-performance` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/fixing-motion-performance/SKILL.md` | `0a2d654902bc04263ce68c8c02967ef03f17b482e855360a5463211d99d7baa9` | Static prompt; zero runtime deps | Transform/opacity motion, `prefers-reduced-motion`, pause controls (M04, M05) | **APPROVE** |
| `fixing-metadata` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/fixing-metadata/SKILL.md` | `b8315ff95a92dcfa48c33e2b4838a31d9448bd46252aab45726549ce865d6547` | MIT (`1.0.1`), static prompt | Route metadata, titles, OG/canonical/robots with truthful copy (M04, M05, M06) | **APPROVE** |
| `reticle` | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/reticle/SKILL.md` | `d413288916849b6c01b91e26cec64d4f6131beebf165c5ffd6d0f1a25819930f` | Browser MCP daemon `3.10.11`; optional `@reticlehq/server` NOT wired | Live browser UI/DOM/network assertions; use Playwright + axe until SDK authorized (M04, M05, M06) | **CAUTION** |

---

## 3. Creative Visualization & Educational Reference Registry (A–H)

Only `tinycharts` is installed locally; all external GitHub repositories below remain `NOT INSTALLED` until explicitly audited for their runtime scripts, licenses, and milestone fit. **Rule:** RescueNet's authoritative Python backend simulation must drive every animated state, packet path, and counter—never introduce a competing frontend simulation engine.

| # | Repository / Reference | Source URL & Inspected Revision | Local Install Status & `SKILL.md` Path | License & Restrictions | Permissions / Network / Deps | Intended RescueNet Use & Milestone | Verdict |
|---|---|---|---|---|---|---|---|
| **A** | **Well-Kept Secrets** | `https://well-kept-secrets.vercel.app/` & lesson `https://well-kept-secrets.vercel.app/#/what-runs-on-crypto/2` (website reference) | `NOT INSTALLED` (live website design reference) | Original site copyright; study UX principles only, never copy private code/assets/branding | Browser inspection only | Step-by-step interactive playback (Prev/Next, Replay/Pause, Zoom/Fit, keyboard nav, "What changed" & explanation panels, mobile layout) (M05) | **APPROVE (Reference Only)** |
| **B** | **SeeCode** | `https://github.com/Aryanutkarsh/SeeCode` (`99252b42731e049fc1bbe093c4e508450750b0c7`) | `NOT INSTALLED` | Verify license in repo manifest before any install | Static/diagram patterns; inspect scripts before local use | Animated system architecture, packet flow, Dijkstra walkthrough, request/response & emergency lifecycle diagrams (M04, M05, M07) | **CAUTION (Audit & Pin Before Use)** |
| **C** | **Tinycharts (April Zhu)** | `https://april-zhu.com/tinycharts` (no invented GitHub URL) | **INSTALLED**: `/home/alucard/.claude/skills/tinycharts/SKILL.md` (38 files verified; `LICENSE` & `NOTICE.md`) | April Zhu personal-use license: prohibits commercial/redistribution without Tinycharts Pro / All Access; statechart/pen excerpts MIT (`statechart-art`, `pstack`) | Reads local skill templates; zero auto-installed npm deps | Process flows, emergency lifecycle, resource allocation, DHCP/status statecharts where personal-use license fits; fall back to original SVG/React where restricted or out of scope (M04, M05) | **CAUTION (Personal-Use License)** |
| **D** | **Anatomy** | `https://github.com/wheresryan22/anatomy` (`1482e8469b0a9e0d8cc18ea2740a01423d29ae80`) | `NOT INSTALLED` | Verify license before install | Prefer lightweight accessible SVG over heavy 3D/GPU deps | Isometric network infrastructure, Hospital/Police/Fire/Rescue buildings, layered device diagrams (M05) | **CAUTION (Prefer Light SVG)** |
| **E** | **Teardown** | `https://github.com/elvarofficial/teardown` (`a91262ac1109051e014662d42ecb0b7bc1f113b1`); listing `skills.sh/elvarofficial/teardown/teardown` | `NOT INSTALLED` | Verify license before install | Reject automatic Three.js, shader, or browser-download scripts unless authorized | Optional interactive router/switch cutaway after core M05 deliverables (M05 post-core) | **CAUTION (Optional Post-Core)** |
| **F** | **Factory Skill** | `https://github.com/AirsupHQ/factory-skill` (`9fde7554e6a30e77ea1008dec08f2ba8d8d37f27`); listing `skills.sh/airsuphq/factory-skill/factory` | `NOT INSTALLED` | Verify license before install | Do NOT import its runtime simulation engine | Borrow single-source-of-truth dispatch/vehicle/queue animation architecture without adding a second engine (M04, M05) | **CAUTION (Principles Only; No Second Engine)** |
| **G** | **Anima** | `https://github.com/Garinmckayl/anima` (`688e6b611868b8a87cb6146442fb5d8c0711d5af`) | `NOT INSTALLED` | Verify license before install | Do NOT import domain-specific biology runtime | Borrow state-driven figure, playback, pause, and model-provenance UI patterns (M05) | **CAUTION (Patterns Only)** |
| **H** | **REA** | `https://github.com/morluto/rea` (`8484551fbb1d00cafe77460425f727d003ccb4d3`) | `NOT INSTALLED` | Inspection toolkit; license verify if ever touched | Prohibited from bypassing access controls or extracting third-party/proprietary UI | Not needed for RescueNet MVP; authorized technical inspection reference only (None) | **REJECT (For Runtime / Proprietary Extraction)** |

---

## 4. Verified Antigravity MCP Servers & Governance

Historical Antigravity inventory. Verify each capability again in the active host.

- `github-mcp-server` — PR/commit/CI inspection and branch workflows (`abdulmueezdev/rescuenet` only; never push/expose secrets).
- `chrome-devtools-mcp` — Local browser console/network/a11y/perf inspection on loopback dev servers (`M04`, `M05`, `M06`).
- `reticle` — Visual browser verification MCP daemon (`3.10.11` reported); do not install `@reticlehq/server` SDK or run external uploads without explicit user/CTO authorization.
- `figma_figma` & `StitchMCP` — Authorized design exploration / diagramming only in M04/M05; never upload private source code, credentials, `.pkt` binaries, or raw XML without authorization.
- `vercel-plugin_vercel` — Deployment/preview guidance; cloud provisioning and production deployment remain **unauthorized** until M06.
- `supabase_mcp` — Present in host; **do not** migrate away from RescueNet's PostgreSQL + SQLAlchemy + Alembic + Flask stack.
- `google-developer-knowledge` — Official developer documentation lookup.

---

## 5. Mandatory Rule for M04 & M05 Frontend Work

1. Consult this registry and read the exact `SKILL.md` files with `read_file` before writing UI or animation code:
   - **M04 Command Center (Applied):** All 15 supplied skills under `/home/alucard/Documents/Antigraivty_Data/.agents/skills/<name>/SKILL.md` (`chisle`, `antislop-code`, `skill-inspector`, `reticle`, `baseline-ui`, `improve-ui`, `create-design-md`, `antislop`, `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, `antislop-copywriting`, `fixing-accessibility`, `fixing-motion-performance`, `fixing-metadata`) were read and applied; `Well-Kept Secrets` (`https://well-kept-secrets.vercel.app/` & `#/what-runs-on-crypto/2`) was inspected read-only via browser for step-feedback UX (`What changed`); `tinycharts` (`SKILL.md` + `LICENSE`) was inspected and excluded for M04 public runtime charts due to personal-use licensing and technical-subject limits; all other creative repos remain `NOT INSTALLED`; Reticle daemon checked (`0` RescueNet sessions, `@reticlehq/server` SDK not installed); design adaptation documented in [DESIGN_ADAPTATION.md](DESIGN_ADAPTATION.md) with root [DESIGN.md](../DESIGN.md) preserved intact (`CTO-05`, `CTO-24`).
   - **M05 Network Explorer & Protocol Lab (6 Core Lessons):** all M04 UI skills plus `fixing-motion-performance`, plus inspected patterns from Well-Kept Secrets, Tinycharts (subject to personal-use scope), and audited SVG diagram techniques.
2. One authoritative backend simulation (`topology.snapshot.json` + `/network/trace` + `/labs/{lesson}/trace` + `/incidents`) drives all visual playback, highlighted links, packet fields, and counters. Never animate a permitted packet when `outcome` is `blocked_by_acl`, `unreachable`, or `unsupported`.

## 6. Codex verification · M05 · 15 December 2026

All 15 supplied paths in §2 resolved and matched the manifest. Read and applied as text, including the Reticle fallback. No project skills directory. Secondary host guide at `~/.agents/skills/reticle/SKILL.md` has digest `7f32f5b0f41cd7cf13e9ae1307dc2efe4fa1e2c9129db065837d72be167b2583`. Neither Reticle MCP nor SDK was available for this app. No Reticle verdict. GitHub MCP available. Used existing Playwright Chromium and axe locally for browser, network, console and motion checks. No Chrome DevTools, Stitch or Figma MCP here. No cloud tools used.

- SkillSpector unavailable. Static review and local hash checks only. Graphify 0.9.123 (Apache-2.0) approved for local isolated CLI analysis of selected source and docs. Temporary home and ignored graph output, no credentials in environment, no plugin hooks, no LLM step. Chisle and pinned MIT Ponytail (guide SHA-256 `9badd22a32e19cb884e46dfa8d3aae82bb81dfa5484105b8b4f0262df823a509`) informed reuse and dependency choices.
- A was opened in a separate browser context for step feedback, keyboard hints, replay and animated paths. B and D–H had public README and MIT license text at the pinned revisions above. Public text from raw.githubusercontent.com was read for evaluation only. A repo license alone does not clear bundled assets, scripts or external services. No execution or installation approved for those candidates. No private data shared with reference sites. No downloaded runtime, background service, hook, copied artwork or browser extension.
- C guide SHA-256 `856e81d566c3a9c25b387067709012896fd2849e689c2052aa7e5b0b3c3dcb7e`, license SHA-256 `1f5d2f3cfc5b94769ae7b599dc6295e5c63cb5c716e4f3fd2f4889d30f2dee62`. Excluded. All device illustrations, routes and lesson graphics use original SVG and CSS. See [design decisions](DESIGN_ADAPTATION.md).

## 7. Antigravity takeover verification · M05-D · 15 December 2026

Following Codex's usage limit at `d70f66359366b3b3cd6a715df801f80726659058`, Google Antigravity re-verified all 15 supplied `SKILL.md` files under `/home/alucard/Documents/Antigraivty_Data/.agents/skills/` against `docs/m00-skills.sha256` (`15/15 OK`) and read all 15 files via `read_file`, plus verified and read text-only `ponytail` at `c01848810e995f356b91dfcf5d1d24fa8c5dda67` (`SHA-256 9badd22a32e19cb884e46dfa8d3aae82bb81dfa5484105b8b4f0262df823a509`). `reticle_session { action: "list" }` reported `0` connected RescueNet sessions (`@reticlehq/server` SDK remains intentionally unwired), so Chromium Playwright and `@axe-core/playwright` provided DOM, network, console, reduced-motion, and WCAG 2.2 AA verification across desktop (`1366×768`, `1280×800`, `1440×900`, `1920×1080`) and mobile/tablet (`360px`, `768px`) regressions. Tinycharts stays excluded and all external creative repos stay `NOT INSTALLED`. Local `graphify` `0.9.123` refreshed without `.pkt`/`.env`/`docs/reference` after M05-D edits to `967` nodes and `2,565` edges (`241` manifest entries); queried `Player()`, `Diagram()`, `LinkControls()`, and `AnalyticsWorkspace()`.

## 8. Antigravity verification · M06-A · 15 December 2026

Re-verified all 15 supplied skill hashes against `docs/m00-skills.sha256` (`15/15 OK`) via `(cd /home/alucard/Documents/Antigraivty_Data/.agents/skills && sha256sum -c ...)` and applied `chisle`, `antislop-code`, `fixing-metadata` (`noindex,nofollow` + OG/Twitter preview tags in `apps/web/index.html` with no localhost URLs), and `skill-inspector` (no new runtime npm or Python dependencies added; `npm audit` 0 vulnerabilities; `pip check` clean). Used `vercel-plugin_vercel` MCP (`abdulmueezshahid550-7130` / `team_LgCJejwjgAp6pl4UGbyqx3ub` Hobby plan) for `rescuenet-api` / `rescuenet-web` preview creation, protection bypass, env verification, and endpoint checks; `update_firewall_config` failed with `403 forbidden: seawallConfig` and `list_integration_configurations` returned `[]`, leaving Neon DB provisioning and optional Hobby WAF custom rule configuration as explicit owner actions. Local `graphify` (`0.9.123`) refreshed after M06-A-R1 edits.

## 9. M06-UX · 15 December 2026

The supplied root and paths in the inventory above resolved. All 15 files matched `docs/m00-skills.sha256`. Applied Chisle, Antislop Code, Baseline UI, Improve UI, Antislop core, UI, Human, Copywriting, Layoutmobile, Fixing Accessibility and Fixing Motion Performance. Reviewed each screen against the established palette and checked controls and reading order during refinement. Reticle guide present, MCP absent. Used Playwright and axe. No SDK or uploads.

Skill Inspector static review only (no SkillSpector binary). Reused the reviewed Apache-2.0 Graphify 0.9.123 executable with a sanitized environment and allowlisted text sources, local ignored graph and no model calls. Ponytail MIT guide at the pinned commit above matched SHA-256 `9badd22a32e19cb884e46dfa8d3aae82bb81dfa5484105b8b4f0262df823a509`. Read-only fetch from raw.githubusercontent.com. No guide scripts, hooks, telemetry, secrets, project uploads or external artwork. Approved for local use within these limits. No new permission, paid asset or dependency.

| Playback option | Decision |
| --- | --- |
| SVG and CSS | Use for route geometry, direction, static reduced-motion states and 170 ms feedback. CSS alone would need extra state for resuming midway through a hop. |
| Existing Web Animations API | Use for the envelope transform and per-hop dash offset. Native pause, seek and rate controls suffice. Cancel effects on replacement or teardown. |
| GSAP | A timeline could coordinate effects. This trace already defines ordered hops and timings, so a second scheduler has no demonstrated benefit. |
| Anime.js | An alternative for keyframes. The required transforms and stroke progress work with native effects. No library trial, download, license assumption or bundle estimate. |

No engine added. Vite entry JS went from 411.47 to 419.53 kB (124.61 to 127.47 gzip), CSS from 37.30 to 40.77 kB (8.63 to 9.38 gzip). Combined compressed increase 3.61 kB. No dependency or lockfile change.

## 10. M06-UX-R1 / 6A · incident network demonstration · 15 December 2026

Applied the same verified UI, copy, accessibility and motion skills listed in §9. Reused the canonical `Diagram`, existing Web Animations API `Player`, and server-confirmed event traces; did not install GSAP, Anime.js or another package. No new external visual sources or licenses were introduced. Static dependency review found no dependency or lockfile change. The `IncidentNetworkView` and report illustration are original React/SVG/CSS and use only the saved snapshot and recorded API data. After the final technical-details disclosure and assertion corrections, the complete compiled PostgreSQL suite passed 161 API tests and 19/19 browser tests; the final build also passed 5/5 foundation browser tests and the focused 6A rerun (1/1), plus lint, typecheck, Vitest (14/14), Vite build and npm audit (0 vulnerabilities). Current JS/CSS entry assets are 452,117/47,067 bytes (134,679/10,350 gzip); no dependency or lockfile impact. Curated temporary Graphify refresh: 279 nodes, 632 edges; `IncidentNetworkView` callers and shared `Diagram`, `Player`, trace and report dependencies were queried. Reticle MCP remains unavailable; no verdict is claimed.
