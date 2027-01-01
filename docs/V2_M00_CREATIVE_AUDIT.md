# RescueNet V2-M00-C — Creative Skill Acquisition & Well-Kept Secrets Architecture Study

- **Task:** V2-M00-C (audit & architecture study only; zero product code, zero dependency changes, `$0` spend)
- **Date:** 2027-01-01
- **Dedicated worktree:** `/home/alucard/Downloads/rescuenet-v2-m00-creative` (original checkout `/home/alucard/Downloads/CN PROJECT` untouched)
- **Branch / Base:** `audit/v2-m00-creative` from `origin/feat/m06-ux-acceptance` (`08c01a5802a4111dfce388bd1067fd6f8fc48ef1`)
- **Owned files only:** `docs/V2_M00_CREATIVE_AUDIT.md`, `docs/CREATIVE_SKILL_REGISTRY.md` (updated), `docs/v2-m00-creative-skills.sha256` (new; `docs/m00-skills.sha256` untouched), `docs/evidence/v2-m00-creative/`
- **Shared skill root:** `/home/alucard/Documents/Antigraivty_Data/.agents/skills/` (spelling intentional; resolves for both Antigravity and Codex)

---

## Mandatory Tooling Evidence

| Tool | Version / Digest | Actual Command & Result |
|---|---|---|
| **Graphify** | `0.9.123` (`/home/alucard/.local/bin/graphify`) | Pre-edit: `graphify update . --no-cluster` → **`1,142` nodes, `3,018` edges, `sensitive_node_files=0`** (no `.pkt`, `.env`, or `docs/reference/`). Queried `HomePage Explorer Diagram IncidentNetworkView Player Labs` + `explain` on `Player`, `IncidentNetworkView`, `Diagram` (see [tools-evidence.txt](evidence/v2-m00-creative/tools-evidence.txt)). Post-edit refresh appended at end of session. |
| **Chisle** | SHA-256 `3e1b35b1d04c91c25d4a0a4456406bd30087beed099824d9612aeab5f3f18f09` | Read and applied for concise structure, YAGNI, and reuse of existing React/Vite/SVG/WAAPI modules. |
| **Ponytail** | SHA-256 `9badd22a32e19cb884e46dfa8d3aae82bb81dfa5484105b8b4f0262df823a509` | Verified locally present at `/home/alucard/Documents/Antigraivty_Data/.agents/skills/ponytail/SKILL.md` (matches approved `c01848810e995f356b91dfcf5d1d24fa8c5dda67`); read and applied as text-only rules (zero new runtime dependencies). |
| **skill-inspector** | SHA-256 `89ab1550769752ffbad782ee63fee3c345d546bded672adaac5fd03d2941aa84` | `skillspector` CLI **NOT INSTALLED** (`which skillspector` empty). Executed manual fallback: deterministic static scan of manifests/scripts/endpoints/persistence/obfuscation + manual review of every flagged file across all 5 repos + `tinycharts`. Lower confidence noted per skill rubric. |
| **M00 manifest** | `docs/m00-skills.sha256` (unmodified) | `(cd /home/alucard/Documents/Antigraivty_Data/.agents/skills && sha256sum -c "$WT/docs/m00-skills.sha256")` → **`15/15 OK`**. |

---

## T1 — Skill Acquisition & `skill-inspector` Security Audit

All 4 MIT skills were cloned into temporary scratch staging, checked out to exact pinned SHAs, scanned **without executing any script or `npm install`**, installed into `/home/alucard/Documents/Antigraivty_Data/.agents/skills/<name>/` (stripping `.git`), read in full (`SKILL.md`), and fingerprinted in [v2-m00-creative-skills.sha256](v2-m00-creative-skills.sha256) (`8/8 OK`).

| Skill | Upstream Repo & Pinned SHA | License | Installed Path | `SKILL.md` / `LICENSE` SHA-256 | Permissions / Outbound Endpoints / Persistence | Verdict & Guardrails |
|---|---|---|---|---|---|---|
| **`teardown`** | `elvarofficial/teardown` @ `a91262ac1109051e014662d42ecb0b7bc1f113b1` | MIT (12 audio samples CC0 1.0 in `sfx/samples/SOURCES.md`) | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/teardown/` | `SKILL.md`: `9395e463e8ff733c4cadafe8dafeceb72fd462a2a1fc89a58c17d3b756b5929b`<br>`LICENSE`: `489451d9c7bd0c07b21c7f094f24d290d52c757bf71fc988ec880aa673fb3820` | Local `ffmpeg`/`python3`/`playwright` (env-overridable); **zero** outbound hosts; **zero** lifecycle scripts; base64 query-param config parser only; writes `./teardown-out` only when invoked. | **APPROVE** — Do not run `npm install` or adopt Three.js without CTO approval. Borrow easing/framing/single-input rules only. |
| **`anatomy`** | `wheresryan22/anatomy` @ `1482e8469b0a9e0d8cc18ea2740a01423d29ae80` | MIT | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/anatomy/` | `SKILL.md`: `3423ada45a05033bb6e320dfc3b3ac832569969a5afb059bbfc9096c5cf0c71b`<br>`LICENSE`: `87c078ab9d90a3044f359e6b563d4e6afea7aa060897cf4f21618687b3856796` | Optional `scripts/session.mjs` reads `~/.claude/projects/` matching `CLAUDE_CODE_SESSION_ID`; optional `scripts/publish.mjs` opens PRs via `gh` only with `--submit`. CDP scripts hit `127.0.0.1` only. Zero background persistence (`profile` regex hits were lathe profiles). | **CAUTION** — Never run `publish.mjs --submit` without owner approval. Prefer lightweight SVG craft over WebGL/3D. |
| **`seecode`** | `Aryanutkarsh/SeeCode` (`skills/seecode`) @ `827744bfa497f8413d6f64c237384dca67359239` (v0.6.7) | MIT | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/seecode/` | `SKILL.md`: `2f0fbb04dabed4de1b1bf6d7206c6cc2d0868ad604d0caccd266921dff95358c`<br>`LICENSE`: `5be261958981f40476e2f0c073bd427f362f92d5f8903b1134eb3527f3854785` | Zero telemetry/accounts (`PRIVACY.md`). Optional outbound: `fonts.googleapis.com`/`fonts.gstatic.com` (disabled by `fonts: "system"`), user-supplied URL in `brand <url>`, pinned `cdn.jsdelivr.net` encoders (`gifenc@1.0.3`, `mp4-muxer@5.2.2`, `webm-muxer@5.1.4`) on browser Export menu. Writes `~/.seecode/` or `<project>/.seecode/` only on `SC config init`. | **CAUTION** — Use `"fonts": "system"` offline; never commit `.seecode/`; do not copy SeeCode runtime into RescueNet. |
| **`anima`** | `Garinmckayl/anima` @ `b8e53da38587fce58e2768c7766829b11018d710` | MIT | `/home/alucard/Documents/Antigraivty_Data/.agents/skills/anima/` | `SKILL.md`: `09302c3995e8b3e0bdc66d6f59bd1d7b4bf60847c45426b6ea78d4b2ac3bb1c4`<br>`LICENSE`: `72c917a0e53ae88b4a081ad84fad1a2e438f917586c4e9843100fc5f241b09aa` | Optional `fetch-protein.mjs` / `icon-lib/net.mjs` query `rcsb.org` / OPM / PubChem only when explicitly run. Local CDP capture hits `127.0.0.1`. Zero background persistence. | **CAUTION** — Do not run biology fetchers or import biology assets. Borrow provenance/pause/reduced-motion discipline only. |

**Note on `SeeCode` SHA:** Registry previously listed `99252b42731e049fc1bbe093c4e508450750b0c7`; audited and installed HEAD `827744bfa497f8413d6f64c237384dca67359239` (v0.6.7). **Note on `anima` SHA:** Registry previously listed `688e6b611868b8a87cb6146442fb5d8c0711d5af`; audited and installed HEAD `b8e53da38587fce58e2768c7766829b11018d710`.

---

## License Register (`factory-skill` + `tinycharts`)

### 1. `AirsupHQ/factory-skill` (`9fde7554e6a30e77ea1008dec08f2ba8d8d37f27`) — **NOT INSTALLED**
- **Why GitHub reports `NOASSERTION`:** The root `LICENSE` file is verbatim **MIT License** (`Copyright (c) 2026 Air Supply Technologies Inc. (airsup.ai)`) with **two appended attribution lines** stating that `vendor/three.bundle.js` contains `three.js` (MIT, `Copyright 2010-2026 three.js authors`, full text in `vendor/LICENSE-three.txt`). Those extra lines prevent GitHub's SPDX classifier from matching standard MIT.
- **Commercial / modification / redistribution terms:** Full MIT rights (use, modify, merge, publish, distribute, sublicense, sell, commercial use) provided both MIT copyright/permission notices are preserved.
- **Security scan:** Zero outbound hosts in scripts; `scripts/record.mjs` invokes `ffmpeg` locally; `scripts/capture.mjs` uses Playwright.
- **Staged hashes (copy deleted after audit):** `SKILL.md` `7b55325d466e7b838873b0bee0acb2f542cbdf94ecc67474e1f6fd688e20a8e9`, `LICENSE` `63b0e96fba6d4644f3a00c7717dd56285343dfdfc79a0658bc12db744d2a5ba2`, `vendor/LICENSE-three.txt` `8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc`.
- **Verdict:** **MIT Verified — Hold Install Pending CTO Approval.** RescueNet must **not** import its Three.js / browser discrete-event runtime (`runtime/des.js`); Flask + PostgreSQL stays the sole simulation authority.

### 2. `tinycharts` (April Zhu, existing install at `~/.claude/skills/tinycharts/`, 38 files)
- **Verified fingerprints (unchanged; official tarball not re-downloaded):**
  - `SKILL.md`: `856e81d566c3a9c25b387067709012896fd2849e689c2052aa7e5b0b3c3dcb7e`
  - `LICENSE`: `1f5d2f3cfc5b94769ae7b599dc6295e5c63cb5c716e4f3fd2f4889d30f2dee62`
  - `NOTICE.md`: `0be0c44b7528dc545f9ca460accc4f4ef3c0440fdfedeaaab3b9cc838d450728`
  - `assets/build.py`: `3b6661bd32c1ae79eeedc5d790b47f06f855b84a0bf1b3bd91c7b6a6a5200eee`
- **License terms:** Free tier = **personal/non-commercial use only** (share generated sheets personally; **prohibits resale, redistribution of the skill or generated sheets in whole or part, and commercial/client/product work**). Commercial use requires **Tinycharts Pro (\$34.90)** or **All Access** (still no redistribution). MIT carve-out applies strictly to adapted `statechart-art` (`Kevin T. Ngo`) and `pstack` (`Lauren Tan`) excerpts per `NOTICE.md`.
- **University / public-portfolio implications:**
  - Private personal coursework study: permitted.
  - **Public GitHub repository / public portfolio deployment (`rescuenet-web`):** **Do NOT commit or bundle** `tinycharts` skill files, kit code, or generated HTML sheets — even non-commercial public repo redistribution conflicts with `"may not: resell or redistribute the skill, in whole or in part, or the sheets it makes"`. RescueNet continues using original React/SVG/CSS with zero Tinycharts output in the repo.
- **No purchases made (`$0`).** Verdict: **CAUTION (Personal-Use Only; Excluded from Public RescueNet Repo/Runtime).**

---

## T2 — Well-Kept Secrets Architecture Study (`https://well-kept-secrets.vercel.app/`)

Fresh headless Chromium (`1366×768`) + VP9 walkthrough video (`wks-lesson-walkthrough.webm`, `415,718` bytes, 12s) + `reducedMotion: 'reduce'` context. **`console_errors: 0`, `page_errors: 0`.** No code, prose, or artwork copied — structural/UX patterns only.

### (a) Information Architecture
- **Fixed `100dvh` 3-column studio shell** (`scrollHeight: 768 === innerHeight: 768`, zero page scroll).
- **Catalog (`Course` sidebar):** Always-accessible left rail with **14 color-coded module folders / 80 lessons** (`01. The Stakes` `0/4` through `14. Whole Systems` `0/4`). Top header adds mode tabs (`Learn`, `Challenges`, `Sandbox`, `Case Files`), `Ctrl+K` search trigger, language selector (`21` locales declared in `<head>` JSON-LD), and light/dark (`Paper` / `Midnight`) toggle.
- **Lesson header & metadata:** Breadcrumb (`01. The Stakes / Lesson 3 of 4`), H1 (`What “Secure” Means`), three compact pills (**`12 min`**, **`Beginner`**, **`12 steps`**), one-line thesis.
- **In-lesson navigator:** Bottom horizontal step rail (`IN THIS LESSON`: numbered circles `1..12` with short 1–2 word labels underneath + `Step X of 12`) paired with right-panel `← Back` and **named forward CTA** (`Next: Secrecy →`, `Next: Integrity →`, etc.; final step links directly to the next lesson).
- **Progress model (`localStorage`):** `wks:done` (ticks sidebar checkmark + updates `0/4 → 1/4` and bottom bar **`PROGRESS 0 / 80 → 1 / 80`** on reaching step 12/12), `wks:recent`, `wks:last`, and `wks:scheme`.

### (b) Diagram-State Binding
- **Walked lesson (`#/security-goals/1..12`, 12 steps):** `svg` element count evolves progressively from `249` (step 2) → `394` (step 12) on an isometric grid backdrop.
- **Live telemetry strip (top-left of stage):** Domain-specific readout cards (`GOALS MET: 0 of 5 → 5 of 5`, `EVE CAN READ: — → yes → no`, `MALLORY CAN CHANGE IT: — → yes → no`). Changed cards flash a brief colored outline pulse.
- **Step phase badge (top-right of explanation drawer):** Explicit `SETUP` / `PROBLEM` / `SOLUTION` / `RECAP` tag per step so learners instantly recognize attack vs fix.
- **Per-step diff & learning checklist:** Right drawer renders **`WHAT CHANGED`** (`+ Mallory on the line`, `~ the payment is sealed`) and ticks **`YOU'LL LEARN`** objectives green as each concept is reached.
- **Failure / adversary states:** Distinct semantic encoding — dashed link lines (`Eve` eavesdropping), red/rose pill labels (`copies`, `flips one bit`, `▲ pays Bob $90`), distinct red-ringed figure base (`Mallory`), and rose-tinted **`WATCH OUT`** callout box inside the explanation drawer. Fix steps introduce green shield/seal indicators, a right-side summary card (`GOAL 1 OF 5: SECRECY`), and final `SCORECARD: THE FIVE GOALS, MET` (`holds` vs `bends`).

### (c) Motion Inventory (Observed Mid-Transition via `document.getAnimations()`)
- **Progression model:** Strictly **step-driven** (zero scroll-driven triggers / zero ScrollTrigger).
- **Measured animations & transitions:**
  - Header/control hover (`background`, `border-color`): **`150ms ease`**
  - SVG node/edge transitions: **`200ms ease`**, **`250ms ease`** (`g`), **`320ms cubic-bezier(0.34, 1.56, 0.64, 1)`** (icon pop)
  - Right-panel step copy entrance (`H2`, `SPAN`, `DIV`): **`360ms`–`420ms linear`**
  - Telemetry chip highlight pulse (`DIV`): **`1500ms linear`**
  - Progress rail / active step indicator (`SPAN`): **`700ms cubic-bezier(0.65, 0, 0.35, 1)`**
  - Packet/path flow (`path`, `g`): **`500ms`**, **`700ms`**, **`1500ms linear`**
- **Keyboard access:** `ArrowRight` (`true`) and `ArrowLeft` (`true`) step cleanly; `Tab` moves logically across header/nav/search controls; micro-legend prints `← → step · R replay · Space pause`.
- **`prefers-reduced-motion: reduce`:** CSS includes `@media (prefers-reduced-motion: reduce)` (`prm: true`); verified under Playwright `reducedMotion: 'reduce'` (`06-wks-reduced-motion.png`) — `css_transitions` collapsed to `[]` (`0`), though `2` active animations remained (stricter `0`-animation still frames recommended for RescueNet).

### (d) Verified Tech Detection
- **Bundler:** Vite (`assets/index-BOXfxVzk.js` **`1,512,055` bytes**, `assets/index-6jFTgAKq.css` **`58,100` bytes**).
- **Hosting:** Vercel (`server: Vercel`, `x-vercel-cache: HIT`).
- **Network / fonts:** **`5` total requests**, **`0` third-party hosts**, **no Google Fonts requests** (CSS declares `JetBrains Mono` and `var(--font)` locally/system fallback).
- **Framework & animation stack:** **Vanilla JS + SVG + CSS Animations/Transitions + Web Animations API + `requestAnimationFrame`**. Verified **absent** in bundle text: React, Vue, Svelte, Preact, GSAP, ScrollTrigger, Lenis, Three.js, Framer Motion, D3.

### (e) `PATTERN → RESCUENET` Mapping Table

All recommendations target existing **React / Vite / SVG / CSS / WAAPI** (`zero` new dependencies required).

| # | Observed WKS Pattern | Decision | Target RescueNet Milestone & Files | Implementation Note (Existing Stack) |
|---|---|---|---|---|
| 1 | **Named forward CTA** (`Next: Secrecy →`) | **ADOPT** | `V2-M04` `Player.tsx` / `Labs.tsx`; `V2-M03` `IncidentNetworkView.tsx` | Replace generic `Next` with next backend step label; keep `<= 24` chars on mobile. Zero deps. |
| 2 | **Phase badge per step** (`SETUP` / `PROBLEM` / `SOLUTION` / `RECAP`) | **ADOPT** | `V2-M04` `model.ts` / `Player.tsx`; `V2-M03` `IncidentNetworkView.tsx` | Map backend `outcome` / trace stage deterministically to RescueNet pill tone (Black/Sky/Ember/Mint). Zero deps. |
| 3 | **Top-of-stage live telemetry chips w/ change pulse** | **ADOPT** | `V2-M02` `Explorer.tsx` / `RouteTracePanel.tsx`; `V2-M04` `Player.tsx` | Show 3 compact tabular-num chips (`PATH COST`, `REACHABLE`, `ACL DECISION` or `DISPATCHED`, `ACKED`, `ALLOCATED`) bound strictly to API response; 400ms CSS border pulse (skipped under reduced motion). Zero deps. |
| 4 | **`WHAT CHANGED` diff strip + `WATCH OUT` box** | **ADOPT** | `V2-M03` `IncidentDetailPage.tsx`; `V2-M02` `RouteTracePanel.tsx`; `V2-M04` `Player.tsx` | Reuse existing `whatChanged` state & `StateNotice` component inside a compact step rail; surface `PT-01..09` & `blocked_by_acl` / `unreachable` caveats as `WATCH OUT`. Zero deps. |
| 5 | **Compact lesson metadata pills** (`12 min`, `Beginner`, `12 steps`) + bottom **numbered horizontal step rail** | **ADOPT** | `V2-M01` `HomePage.tsx`; `V2-M04` `Labs.tsx` / `Player.tsx` | Add honest static metadata on lab catalog cards & horizontal step rail with 1–2 word labels under existing `Player` toolbar. Zero deps. |
| 6 | **Persistent `You'll learn` checklist + `localStorage` completion count** | **ADAPT** | `V2-M01` `HomePage.tsx`; `V2-M04` `Labs.tsx` | Client-only UX progress badge (`rescuenet:lab-progress`) **strictly separate** from PostgreSQL simulation state; never imply backend mastery/persistence. |
| 7 | **Fixed `100dvh` 3-column studio shell** | **ADAPT** | `V2-M04` `Labs.tsx` / `labs.css`; `V2-M02` `Explorer.tsx` | Apply on desktop `>=1280px` only with internal scroll safety; keep clean single-column stacking at `360px`/`768px` (no clipped controls). |
| 8 | **In-diagram adversary/failure encoding** (dashed link, red badge, pill callout) | **ADAPT** | `V2-M02` `Diagram.tsx`; `V2-M03` `IncidentNetworkView.tsx` | Adapt for `disabled` links, `blocked_by_acl` stops at `CentralRouter:Gi0/1`, and `unreachable` endpoints using high-contrast black/Ember outlines + icon glyphs (color never sole cue). |
| 9 | **Keyboard micro-legend** (`← → step · R replay · Space pause`) | **ADOPT** | `V2-M04` `Player.tsx`; `V2-M03` `IncidentNetworkView.tsx` | Match existing `Player` keybindings with small styled `<kbd>` hints below Next/Back. Zero deps. |
| 10 | **Embedded `holds` / `bends` recap scorecard** | **ADAPT** | `V2-M04` `Player.tsx` (OSPF/ACL recap); `V2-M03` `IncidentNetworkView.tsx` | Render compact recap table comparing `Primary`, `Backup (link-33/34)`, and `Core SPOF (link-30)` derived from actual trace results. |
| 11 | **21-locale i18n switcher + Challenges/Sandbox tabs** | **REJECT** | N/A | Out of P0 scope (`PRD.md`); adds translation maintenance with zero grading/demo value. |
| 12 | **Global `Ctrl+K` command search** | **REJECT** | N/A | Overkill for 6 protocol labs + 5 routes; revisit only if catalog grows >15 lessons. |
| 13 | **Leaving 2 animations active under `reduced-motion`** | **REJECT** | `V2-M04` `Player.tsx` | RescueNet enforces `0` motion / instant static final state under `prefers-reduced-motion: reduce`. |
| 14 | **Adding GSAP / Three.js / Framer Motion / D3** | **REJECT** | All | WKS itself achieves studio quality with **zero** animation libs. Existing React + SVG + WAAPI already supports pause, seek, rate, and reduced motion. |

---

## Recommended Design-Language Proposal (Owner Approval Required Before V2-M01)

Keep root [DESIGN.md](../DESIGN.md) intact as RescueNet's distinctive identity (**Slush light paper `#ffffff` / Sky Wash `#dceeff`, crisp `#000000` sticker outlines, Electric Blue `#4da2ff`, Mint Pop `#55db9c`, Ember `#fb4903`, Sunburst `#ffd731`, Voltage Violet `#5c4ade`, tabular numerals**), and layer **five structural upgrades** learned from Well-Kept Secrets + our 4 newly installed MIT skills:

1. **Studio composition (`V2-M01`–`V2-M04`):** Three-zone desktop lesson workspace (collapsible lab/module rail or command queue on left, SVG stage with top telemetry strip + bottom horizontal step rail in center, phase-badged explanation + `WHAT CHANGED` + `WATCH OUT` drawer on right); stacks cleanly at `<= 1024px`.
2. **Visual hierarchy (`seecode` + `anatomy` craft):** Keep stage background calm (subtle pale isometric dot/grid paper) so **one focal path** carries Electric Blue / Mint / Ember contrast; all other devices stay muted crisp outlines with consistent thickness. Add subtle isometric hardware silhouettes only if drawn in pure original SVG (`runtime_verified: false` clearly marked).
3. **Truth & provenance (`anima` + RescueNet rule):** Keep every readout, step badge, cost, ACL decision, and `holds`/`bends` scorecard generated strictly from Flask/PostgreSQL responses and `topology.snapshot.json` — zero frontend mock physics, zero `factory-skill` second engine.
4. **Motion discipline (`teardown` + WKS + `fixing-motion-performance`):** Standardize UI transitions at `150ms–200ms ease`, step-state switches at `320ms–420ms` transform/opacity, telemetry highlight pulse `400ms–700ms`, hop playback via existing WAAPI, and **strict `0`-animation static state** under `prefers-reduced-motion: reduce`.
5. **Typography & copy (`antislop-copywriting`):** Retain current RescueNet fonts (`tabular-nums` for costs/IPs/sim clocks), add `<kbd>` shortcut chips (`← →`, `R`, `Space`), and name forward buttons after the actual next step (`Next: Backup reroute →`).

**Open decision for Owner/CTO before V2-M01:** Confirm (a) approval of this hybrid Slush-palette + WKS-layout design language, and (b) whether `factory-skill` (`AirsupHQ/factory-skill`, verified MIT + Three.js attribution) should remain `NOT INSTALLED` (recommended — RescueNet uses SVG/WAAPI, no second engine).

---

## Evidence Index

| Artifact | Purpose |
|---|---|
| [v2-m00-creative-skills.sha256](v2-m00-creative-skills.sha256) | New SHA-256 manifest for `teardown`, `anatomy`, `seecode`, `anima` (`8/8 OK`; `docs/m00-skills.sha256` untouched) |
| [tools-evidence.txt](evidence/v2-m00-creative/tools-evidence.txt) | Actual `graphify 0.9.123` pre-edit update, sensitive-file check (`0`), queries, `explain` outputs, and post-edit refresh |
| [t1-skill-audit.json](evidence/v2-m00-creative/t1-skill-audit.json) | Complete T1 acquisition, static scan, license, and verdict record incl. `factory-skill` & `tinycharts` |
| [t2-wks-study.json](evidence/v2-m00-creative/t2-wks-study.json) | Well-Kept Secrets 12-step DOM, SVG, animation, keyboard, reduced-motion, bundle, and header telemetry |
| [01-wks-catalog.png](evidence/v2-m00-creative/01-wks-catalog.png) | WKS default landing lesson + persistent 14-module / 80-lesson Course sidebar (`0/80`) |
| [02-wks-lesson-step1.png](evidence/v2-m00-creative/02-wks-lesson-step1.png) | WKS `#/security-goals` Step 1/12 (`SETUP`, `0 of 5` goals, `12 min`, `Beginner`, `12 steps`) |
| [03-wks-lesson-mid.png](evidence/v2-m00-creative/03-wks-lesson-mid.png) | WKS `#/security-goals` Step 4/12 (`PROBLEM`, `Mallory` tampering, `WATCH OUT`, `WHAT CHANGED`) |
| [04-wks-lesson-adversary.png](evidence/v2-m00-creative/04-wks-lesson-adversary.png) | WKS `#/security-goals` Step 3/12 (`SOLUTION`, `Eve` sees noise, dashed intercept path, goal summary card) |
| [05-wks-lesson-final.png](evidence/v2-m00-creative/05-wks-lesson-final.png) | WKS `#/security-goals` Step 12/12 (`RECAP`, `5 of 5` goals, `holds`/`bends` scorecard, sidebar `1/4`, `PROGRESS 1/80`) |
| [06-wks-reduced-motion.png](evidence/v2-m00-creative/06-wks-reduced-motion.png) | WKS `#/caesar-to-enigma` Step 1/12 under `prefers-reduced-motion: reduce` (`0` CSS transitions) |
| [wks-lesson-walkthrough.webm](evidence/v2-m00-creative/wks-lesson-walkthrough.webm) | Compressed 12s VP9 walkthrough capture (`415,718` bytes) |
