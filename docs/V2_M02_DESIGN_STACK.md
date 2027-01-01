# RescueNet V2-M02-PREP — Design Stack Audit, Impeccable Setup, Motion Spike & Desktop Scope

- **Date:** 2027-01-02
- **Base commit (`origin/main`):** `ada4a3355a653a69ae36ecaf017c25cdbd87823d` (post PR #18)
- **Prep branch / worktree:** `docs/v2-m02-prep-design-stack` (`/home/alucard/Downloads/rescuenet-v2-m02-prep`)
- **Spike branch / worktree:** `spike/gsap-lenis-eval` (`/home/alucard/Downloads/rescuenet-v2-m02-spike`, [PR #19](https://github.com/abdulmueezdev/rescuenet/pull/19) @ `ba899491b62f2c9a4cc4b89d6e21bc40a42c113e`, `[SPIKE — DO-NOT-MERGE]`)
- **Spend:** `$0` (zero paid accounts, zero subscriptions, zero cloud/provider writes, zero product code changes on `main`)
- **Strict ownership:** `docs/CREATIVE_SKILL_REGISTRY.md`, `docs/V2_M02_DESIGN_STACK.md`, `docs/v2-m00-creative-skills.sha256` (appended only), `docs/evidence/v2-m02-prep/`, Impeccable project-scope config/skills (`.agent/`, `.agents/`, `.codex/`, `.impeccable/config.json`), plus CTO-approved V2-M02-C Phase 0 policy edits to `PRD.md` and `docs/ROADMAP.md`. `DESIGN.md`, `AImemory.md`, and `docs/CTO_ISSUES.md` remain untouched on PR #20 so PR #21 merges without conflict.

## Mandatory Tooling Evidence

| Tool | Version / Digest | Result |
|---|---|---|
| **Graphify** | `0.9.123` | Isolated allowlist (zero `.pkt`, `.env`, `docs/reference/`): pre-edit `825` nodes / `2,296` edges (`sensitive_in_manifest: 0`); queried `Player Labs Diagram Explorer NetworkPage`, explained `Player` (24 connections) and `Diagram` (14 connections). See [tools-evidence.txt](evidence/v2-m02-prep/tools-evidence.txt). |
| **Chisle** | SHA-256 `3e1b35b1d04c91c25d4a0a4456406bd30087beed099824d9612aeab5f3f18f09` | Applied for YAGNI, minimal dependencies, and concise evidence-first documentation. |
| **Ponytail** | SHA-256 `9badd22a32e19cb884e46dfa8d3aae82bb81dfa5484105b8b4f0262df823a509` | Text-only rules verified; no plugin hooks authorized. |
| **skill-inspector** | SHA-256 `89ab1550769752ffbad782ee63fee3c345d546bded672adaac5fd03d2941aa84` | `skillspector` CLI not installed; executed full manual static + semantic review of `impeccable@4.13.22` + `@impeccable/cli-linux-x64@0.1.57` + upstream `pbakaus/impeccable@0e1a11e`. |
| **Existing manifests** | `docs/m00-skills.sha256` / `docs/v2-m00-creative-skills.sha256` | `15/15 OK` (untouched) and `8/8 OK` (lines 1–8 byte-identical) + `7/7 OK` appended Impeccable fingerprints. |

---

## T1 — Owner Design Resource Registry Audit (`WEB_References.docx`)

### RescueNet CSS Architecture & Constraint Check
RescueNet currently loads `@tailwindcss/vite` (`4.3.5`) + `@import "tailwindcss";` in `apps/web/src/styles.css` strictly for a small set of layout utility classes (`flex`, `grid`, `gap-*`, `p-*`, `text-balance`, `text-pretty`, `tabular-nums`) alongside ~2,150 lines of semantic plain CSS (`styles.css` + `labs.css`). **Enforced constraint:** NO Tailwind component migration, NO shadcn/ui adoption, NO wholesale component-library adoption, and NO paid accounts.

### `replacements.fyi` (e18e) Native-First Check
`replacements.fyi` focuses on replacing bloated micro-utility npm packages with lighter/native equivalents rather than creative engines like GSAP or Lenis. Applying its native-first lens to RescueNet:
- **Motion:** Native CSS `@keyframes`/transitions and existing WAAPI (`Element.animate` in `Diagram.tsx`) replace Anime.js, Motion, and Animista runtime libraries at `0 KB`.
- **Scroll:** Native `scroll-behavior`, `IntersectionObserver`, and `ResizeObserver` replace Lenis on compact operational screens (`<= 1.5` viewports).
- **UI & Diagrams:** Native `<dialog>`, `<details>`, semantic `<table>`, and inline `<svg>` replace Kokonut, Aceternity, Magic UI, Bklit, RetroUI, SmoothUI, and unDraw runtime wrappers.
- **Icons:** Individually vendored inline Phosphor duotone SVGs replace installing `@phosphor-icons/react`.

### Complete 29-Entry Audit Table

| # | Resource & URL | License | Maintenance | Security / Privacy Notes | Tailwind Dep | Native Alt (`replacements.fyi` lens) | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | **Kokonut UI** (`https://kokonutui.com`) | MIT (core free components; `kokonut-labs/kokonutui`) | Active | Copy-paste registry; brings Motion + shadcn deps | **Yes** (`Tailwind` + `shadcn` + `Motion`) | Plain CSS cards + WAAPI/CSS transitions | **REFERENCE-ONLY** |
| 2 | **Anime.js** (`https://animejs.com`) | MIT (v4) | Active | Pure client JS; low risk | No | Existing WAAPI + CSS `@keyframes` | **REJECT** (redundant with WAAPI/GSAP) |
| 3 | **Motion** (`https://motion.dev`) | MIT core (`motion/react`); **Motion+ paid** | Active | Avoid paid Motion+ tiers | No | Existing WAAPI + CSS transitions | **REJECT** (redundant runtime) |
| 4 | **Bklit UI** (`https://bklit.com`) | MIT (`bklit/bklit-ui`) | Active | Registry code; shadcn themed | **Yes** (`Tailwind` + `shadcn`) | Existing `BarChart.tsx` + semantic `<table>` | **REFERENCE-ONLY** |
| 5 | **Manus** (`https://manus.im`) | Proprietary SaaS ToS | Commercial | Account required; **paid credits / uploads code** | N/A (AI builder) | Local agents + Stitch/audited skills | **REJECT** (account/spend/privacy) |
| 6 | **Paper Shaders** (`https://shaders.paper.design`) | MIT / Apache-2.0 (`@paper-design/shaders`) | Active | WebGL canvas GPU load; clashes with flat Slush outline aesthetic | No | Pure flat SVG + Sky Wash `#dceeff` | **REJECT** (style mismatch & GPU cost) |
| 7 | **GSAP** (`https://gsap.com/resources/React`) | Standard "no charge" license (**100% free incl. plugins & commercial since 3.13**; npm `3.15.1`) | Very active (GreenSock) | Clean npm package; no telemetry | No | CSS/WAAPI for simple fades; GSAP only for sequenced choreography | **ADOPT-PARTIAL** (T3 spike: lazy-loaded only, never on SVG/WAAPI; requires CTO gate) |
| 8 | **Lenis** (`https://www.lenis.dev`) | MIT (`darkroomengineering/lenis`; npm `1.3.32`) | Very active | Hijacks wheel interpolation; needs `data-lenis-prevent` on nested scrollers | No | Native scroll (`scroll-behavior`) | **REJECT** on operational/lab routes (T3 spike: lagged wheel `160px` vs `800px` native) |
| 9 | **Neo-brutalism UI** (`https://neo-brutalism-ui-library.vercel.app`) | MIT / open copy-paste (`neobrutalism.dev`) | Active | External registry; shadcn/Tailwind | **Yes** (`Tailwind` + `shadcn`) | Existing `styles.css` Slush outlines | **REFERENCE-ONLY** |
| 10 | **Aceternity UI** (`https://ui.aceternity.com`) | Proprietary / Freemium (paid All-Access blocks) | Active | Heavy Motion + dark-glow aesthetic; violates `DESIGN.md` | **Yes** (`Tailwind` + `Motion`) | Flat Slush cards | **REJECT** (license/style/Tailwind) |
| 11 | **Magic UI** (`https://magicui.design`) | MIT core (`magicuidesign/magicui`); paid Pro | Active | Glowing marketing effects clash with `DESIGN.md` | **Yes** (`Tailwind` + `Motion`) | Native CSS/SVG | **REFERENCE-ONLY** |
| 12 | **Swishy AI** (`https://www.swishy.ai`) | Proprietary SaaS ToS | Commercial | Account/paid AI After Effects tool | N/A | Native SVG/WAAPI/CSS | **REJECT** (account/spend) |
| 13 | **Variant** (`https://variant.com/community`) | Proprietary SaaS ToS | Commercial | Account/inspiration site; no asset rights | N/A | Public study only (no account) | **REJECT** (account/proprietary) |
| 14 | **UI.Unlumen** (`https://ui.unlumen.com`) | Freemium (free + paid Pro) | Active | Registry CLI installs Tailwind/shadcn | **Yes** (`Tailwind` + `shadcn`) | Plain CSS components | **REJECT** (Tailwind/freemium) |
| 15 | **Skiper UI** (`https://skiper-ui.com`) | Freemium (free + paid Pro) | Active | Registry CLI installs Tailwind/shadcn | **Yes** (`Tailwind` + `shadcn`) | Plain CSS components | **REJECT** (Tailwind/freemium) |
| 16 | **Animista** (`https://animista.net/play/basic`) | FreeBSD-style free CSS license | Stable | Copy-paste pure CSS only; zero runtime/endpoints | No | Directly generates native CSS `@keyframes` | **VENDOR-PATTERN** (copy individual transform/opacity keyframes + notice + reduced-motion off) |
| 17 | **Phosphor Icons** (`https://phosphoricons.com/?weight=duotone`) | MIT | Very active | Zero risk when vendoring individual SVGs offline | No | Inline `<svg>` (`<= 1 KB` each) | **VENDOR-PATTERN** (vendor individual duotone SVGs + MIT attribution; do NOT install full npm pack) |
| 18 | **Layers** (`https://layers.to/explore`) | Proprietary inspiration platform | Active | No code/asset license; account for posting | N/A | Visual inspiration only | **REFERENCE-ONLY** |
| 19 | **Vibe UI** (`https://vibeui.online`) | Prompt library ToS | Variable | Untrusted prompt snippets; review before reuse | Often Tailwind | Curated `DESIGN.md` + Impeccable | **REFERENCE-ONLY** |
| 20 | **Replacements** (`https://replacements.fyi/`) | Open community DB (`e18e`) | Active | Read-only web lookup; zero runtime | No | N/A (is the alternative index) | **ADOPT** (dev audit reference) |
| 21 | **Vengence UI** (`https://www.vengenceui.com`) | Commercial / paid tiers | Active | Proprietary templates | **Yes** (`Tailwind` + `shadcn`) | Plain CSS components | **REJECT** (paid/Tailwind) |
| 22 | **RetroUI** (`https://retroui.dev`) | MIT core (community variants) | Active | Tailwind/shadcn styling | **Yes** (`Tailwind` + `shadcn`) | Existing `styles.css` Slush outlines | **REFERENCE-ONLY** |
| 23 | **SmoothUI** (`https://smoothui.dev`) | MIT core | Active | Tailwind v4 + shadcn/Motion | **Yes** (`Tailwind` + `shadcn`) | Plain CSS + existing WAAPI | **REFERENCE-ONLY** |
| 24 | **Fontshare** (`https://www.fontshare.com/`) | **Mixed:** **ITF FFL** (closed-source, free commercial, **no GitHub redistribution** — e.g. *Satoshi*, *General Sans*) vs **SIL OFL 1.1** (redistributable — e.g. *Space Grotesk*, *Plus Jakarta Sans*, *JetBrains Mono*) | Active (ITF) | **Never hotlink Fontshare CDN** (third-party call violates `PRD.md` U05). **Never commit ITF FFL `.woff2` files** to public GitHub! | No | Self-host via `@fontsource/*` (SIL OFL 1.1 only, e.g., existing `Inter` + `Bowlby One`) | **VENDOR-PATTERN** (SIL OFL 1.1 fonts only w/ `OFL.txt`); **REJECT** ITF FFL fonts for repo bundling |
| 25 | **Motion Primitives** (`https://motion-primitives.com`) | MIT (`ibelick/motion-primitives`) | Active | Requires Motion + Tailwind | **Yes** (`Tailwind` + `Motion`) | Native CSS/WAAPI | **REFERENCE-ONLY** |
| 26 | **Refero Style** (`https://styles.refero.design`) | Proprietary SaaS / ToS | Active | Design inspiration; do not copy third-party brand systems | N/A | Root `DESIGN.md` + `DESIGN_ADAPTATION.md` | **REFERENCE-ONLY** |
| 27 | **unDraw** (`https://undraw.co/illustrations`) | Custom permissive license (free commercial, no attribution; **no bulk redistribution, no AI/ML training**) | Active | Generic stock style; RescueNet already uses original topology SVGs | No | Original SVG (`beacon.svg`, `cable.svg`, `Hardware.tsx`) | **REFERENCE-ONLY** |
| 28 | **UI Colors** (`https://uicolors.app`) | Free web utility ToS | Active | Never paste secrets; RescueNet palette locked in `DESIGN.md` | Tailwind-oriented export | Existing WCAG-audited CSS tokens | **REFERENCE-ONLY** |
| 29 | **Interface Craft** (`https://www.interfacecraft.dev`) | Inspiration / card patterns | Active | Review individual snippets/licenses | Often Tailwind | Existing `NextActionCard` + Slush cards | **REFERENCE-ONLY** |

### Asset-Candidate Guardrails ($0)
1. **Phosphor duotone SVGs (MIT):** Vendor ONLY the specific `.svg` files needed into `apps/web/src/components/icons/` (keep MIT copyright notice in header/attribution doc). Do NOT add `@phosphor-icons/react` to `package.json`.
2. **Fontshare:** Verify the **specific typeface's license** before touching any font file. Only **SIL OFL 1.1** fonts may be committed or installed via `@fontsource/*` (with `OFL.txt`). **ITF Free Font License** fonts (e.g., *Satoshi*, *General Sans*) may NOT be committed to GitHub or hotlinked.
3. **Animista keyframes:** Copy strictly `transform` / `opacity` `@keyframes` with the FreeBSD notice, wrapped so `@media (prefers-reduced-motion: reduce)` forces `animation: none;`.
4. **No accounts / no spend:** Zero sign-ups or trials for Manus, Swishy AI, Variant, Aceternity Pro, Skiper Pro, Unlumen Pro, Vengence UI, Motion+, or Refero.

---

## T2 — Impeccable (`4.13.22`) Audit, Project-Scope Install & Doctor Report

Full structured audit: [impeccable-audit.json](evidence/v2-m02-prep/impeccable-audit.json) · Doctor output: [impeccable-doctor.json](evidence/v2-m02-prep/impeccable-doctor.json) · Fingerprints: [v2-m00-creative-skills.sha256](v2-m00-creative-skills.sha256)

### Static & Supply-Chain Audit (Pre-Install)
- **npm package:** `impeccable@4.13.22` (`Apache-2.0`, SLSA provenance `https://slsa.dev/provenance/v1`, repo `https://github.com/pbakaus/impeccable`, tag `skill-v4.13.22` @ `0e1a11e3f501388468b5d9949534f95a45dbb554`, maintainer `paulbakaus`, integrity `sha512-9LP2G5G3kbJnDDaDOHMyeN8zcXYvOwrcQkiD2Z4u6C+W5rGFPAuCSdFY3O6QROlSpht+w3Uj45n5ymXDmSFaxA==`). **Zero** `preinstall`/`install`/`postinstall` scripts.
- **Engine binary:** `@impeccable/cli-linux-x64@0.1.57` (`Apache-2.0`, `31,157,151` bytes unpacked, maintainers `paulbakaus`, `abdulwahabone`), verified SHA-256 `1517e176bb5c6ffe4cbec115daf160d5bb993fc612d3fba942ab873de1eb5f3a` matching `skill/scripts/engine-checksums.txt`.
- **Bundle integrity:** `crates/skills/src/bundle_signature.rs` verifies Ed25519 signature + SHA-256 against compiled public keys before extracting `universal.zip` from GitHub Releases.
- **Sudo / Payment:** None (`$0`). Optional cloud/Pro/Loop features were NOT enabled or signed into.

### Two Audited `CAUTION` Findings & Mitigations
1. **Default `~/.impeccable/bin/0.1.57/impeccable` cache write:** `cli/bin/cli.js` (`seedCacheFromPackage`) and `crates/skills/src/engine_binary.rs` cache the 31 MB engine binary under `~/.impeccable` by default. **Mitigation:** All setup invocations ran with `IMPECCABLE_HOME=<scratch>/impeccable-home` and `IMPECCABLE_NO_ENGINE_CONSOLIDATION=1`. Verified `~/.impeccable` remained **ABSENT** before and after every command.
2. **Optional telemetry subsystem (`crates/context/src/telemetry.rs`):** World Builder's optional roll API supports `POST https://impeccable.style/api/chosen` only after explicit user consent (`"telemetry": true` + `"telemetryAnswered": 1`). **Mitigation:** Passed `IMPECCABLE_NO_TELEMETRY=1 DO_NOT_TRACK=1` on every call AND wrote `"telemetry": false` into `.impeccable/config.json` (permanent project-wide kill-switch).

### Static Hook Review & Executed Setup
- **Reviewed before `hooks on`:** `.agents/hooks.json` (Antigravity) and `.codex/hooks.json` (Codex) invoke the local `impeccable hook` launcher on `PostToolUse` (timeout `5s`) and `Stop` (timeout `30s`). `crates/hook/src/hook.rs` runs a purely local deterministic 63-rule UI linter, fast-exits on non-UI/sensitive/generated/out-of-project paths, makes **zero** network calls, and always exits `0`.
- **Install command:** `npx --yes impeccable@4.13.22 install --providers=antigravity,codex --scope=project --yes` (isolated env above).
- **Hooks command:** `npx --yes impeccable@4.13.22 hooks on` (wrote `.impeccable/config.json` and `.impeccable/config.local.json`, repaired nothing outside project).
- **Added files (137 skill/agent files, zero binaries in repo, zero CI guard hits):**
  - `.agent/skills/impeccable/` (`2.3 MB`) — Antigravity skill + references + scripts (no `scripts/bin/`)
  - `.agents/skills/impeccable/` (`2.4 MB`) — Codex skill + references + scripts (no `scripts/bin/`)
  - `.codex/agents/` (`64 KB`) — 5 TOML agent profiles
  - `.agents/hooks.json`, `.codex/hooks.json`
  - `.impeccable/config.json` (committed: `hook.enabled: true`, `limits: { maxFindings: 5, maxChars: 8000 }`, `telemetry: false`)
  - `.impeccable/config.local.json` (**NOT committed**: `hook.consent: "accepted"`, excluded via `.git/info/exclude` / explicit staging)
- **`/impeccable init` status:** Not a CLI command — it is an interactive agent playbook (`reference/init.md`) that writes root `PRODUCT.md` only after user confirmation. Because RescueNet already has `PRD.md` + `DESIGN.md` and root `PRODUCT.md` is outside V2-M02-PREP file ownership, `PRODUCT.md` was **not** created silently.
- **`npx impeccable@4.13.22 doctor --json`:** Exit `0`, `ruleRegistryAvailable: true`, `1` advisory finding: `design-md-sprawl` (`severity: "route"`, `DESIGN.md` is `20,825` bytes; `design-compact` **not** executed without owner/CTO agreement).
- **Fingerprints appended (lines 1–8 byte-identical, 7 new entries verified `7/7 OK`):** `.agent/skills/impeccable/SKILL.md`, `.agent/skills/impeccable/reference/init.md`, `.agent/skills/impeccable/scripts/engine-checksums.txt`, `.agents/skills/impeccable/SKILL.md`, `.agents/skills/impeccable/reference/init.md`, `.agents/hooks.json`, `.codex/hooks.json`.
- **Verdict:** **`CAUTION`** — safe for project-scoped local use with `telemetry: false`, explicit `IMPECCABLE_HOME` if avoiding `~/.impeccable`, and no unapproved cloud/Loop sign-in.

---

## T3 — GSAP + Lenis Motion Spike (`spike/gsap-lenis-eval`, DO-NOT-MERGE)

Scoped prototype on `/labs/ospf` (`1366×768`): `useDesktopSmoothScroll.ts` (Lenis `1.3.32` desktop-only, disabled on touch, `<= 1024px`, and `prefers-reduced-motion: reduce`; `data-lenis-prevent` on `.table-scroll` and `.insight`) + GSAP `3.15.1` step-insight transition (`opacity` + `y` on `.insight-step-body` ONLY; **zero** GSAP calls on `<svg>`, `Marker`, or `[data-progress]`). Full JSON: [spike-metrics.json](evidence/v2-m02-prep/spike-metrics.json).

### Exact Measurements (BEFORE `ada4a33` vs AFTER `gsap@3.15.1` + `lenis@1.3.32`)

| Metric | Gate | BEFORE (`ada4a33`) | AFTER (Spike) | Delta / Result |
|---|---|---:|---:|---|
| Entry JS raw / gzip (`gzip -c`) | — | `467,605` / `139,398` B | `564,750` / `174,407` B | `+97,145` raw / **`+35,009` B gzip** (Vite >500 kB chunk warning) |
| Entry CSS raw / gzip (`gzip -c`) | — | `53,194` / `11,309` B | `53,757` / `11,430` B | `+563` raw / **`+121` B gzip** |
| **Total gzip delta** | **`<= +60 KB`** | `150,707` B | `185,837` B | **`+35,130` B (`+34.31 KiB`) — PASS** |
| Playback + scroll FPS (`1366×768`) | No sustained `<55fps` | `60.0` avg (`p50 16.7ms`, `p95 16.8ms`, `max 16.8ms`, `0` drops) | `60.21` avg (`p50 16.7ms`, `p95 16.7ms`, `max 16.8ms`, `0` drops) | **PASS** (headless software compositor; not physical GPU thermal proof) |
| `maxScrollSeen` (5× `wheel(0, 160)`) | Scroll parity check | `800px` | **`160px`** | **Friction noted:** Lenis `lerp: 0.12` lagged wheel bursts vs instant native scroll |
| `prefers-reduced-motion: reduce` | **Hard gate: static** | `0` anims, no Lenis | `0` anims, `0` GSAP tweens, `lenisActive: false` | **PASS** |
| Axe WCAG 2.2 AA (`/labs/ospf`) | **Hard gate: `0`** | `0` violations | `0` violations | **PASS** |
| WAAPI conflict check | One engine/element | `1` WAAPI anim, `hasSvgGsap: false` | `1` WAAPI anim, `hasSvgGsap: false`, `2` GSAP tweens on `.insight-step-body` | **PASS** |
| Touch / narrow guard (`768×1024`) | Disabled | `lenisActive: false` | `lenisActive: false` | **PASS** |
| Deep link (`#lab-player`) | Exact scroll | N/A (anchor added in spike) | `targetExists: true`, `targetTop: -0.23px` | **PASS** |
| Skip link (`Tab` → `Enter`) | Focus `#content` | — | `skipFocused: true`, `activeIdAfterEnter: "content"` | **PASS** |
| Route exit (`/labs/ospf` → `/labs`) | Clean teardown | `scrollY: 0` | `lenisClass: false`, `lenisActive: false`, `scrollY: 0` | **PASS** |

- **Evidence files:** [before-labs-playback.webm](evidence/v2-m02-prep/before-labs-playback.webm) (`1,046,077` B), [after-labs-playback.webm](evidence/v2-m02-prep/after-labs-playback.webm) (`1,205,996` B), [before-labs-reduced-motion.png](evidence/v2-m02-prep/before-labs-reduced-motion.png), [after-labs-reduced-motion.png](evidence/v2-m02-prep/after-labs-reduced-motion.png), [spike-metrics.json](evidence/v2-m02-prep/spike-metrics.json).

### Recommendation: **`ADOPT-PARTIAL`**
- **Lenis (`1.3.32`): `REJECT` for operational & lab routes** (`/command`, `/incidents/:id`, `/network`, `/labs/:lesson`, `/analytics`). Those desktop screens sit near 1–1.5 viewports, nested `data-lenis-prevent` containers add friction, and Lenis lagged fast wheel bursts (`160px` vs `800px` native). Reconsider only if a future long-scroll storytelling landing page explicitly needs it.
- **GSAP (`3.15.1`): Conditional `ADOPT-PARTIAL` (lazy-loaded ONLY)** — passes every technical gate, but adds `+34 KB` gzip synchronously and triggers Vite's `>500 kB` chunk warning. Use native CSS/WAAPI for simple fades/slides (`0 KB`); introduce dynamically imported GSAP only when a V2-M02..M04 feature genuinely requires multi-step sequenced choreography (never touching `<svg>` / WAAPI elements).
- **Gate:** Adoption into product code requires explicit CTO gate + owner approval **after** reviewing this report and the `[SPIKE — DO-NOT-MERGE]` PR.

---

## T4 — Owner Desktop-Only Scope Decision (Applied in V2-M02-C Phase 0)

CTO approved applying the §T4 desktop-only wording to `PRD.md` and `docs/ROADMAP.md` on this PR (retaining existing `360px`/`768px` overflow and axe tests as non-breaking regression guards). Below is the wording applied:

### Proposed `PRD.md` Updates
- **`U05` (replace):** `Desktop/laptop-first keyboard-accessible UI (1280×720, 1366×768, 1440×900, 1920×1080), strict reduced motion, meaningful loading/error/retry states; no unrelated third-party calls. No new mobile-specific feature work in V2-M02+; preserve basic non-breaking readability.`
- **`UX and success` (amend sentence):** `Test primary journeys at 1280×720, 1366×768, 1440×900, and 1920×1080 (desktop/laptop viewports); target WCAG 2.2 AA with zero automated violations and manual keyboard pass. Do not invest V2-M02+ milestone scope in new mobile layouts or touch gestures.`
- **`Non-goals` (append):** `No dedicated mobile-app parity, touch-first diagram gestures, or mobile layout redesigns for V2-M02+.`

### Proposed `docs/ROADMAP.md` Updates
- **`Scope control` (append):** `Desktop-only scope (effective V2-M02+): primary target is desktop/laptop viewports (1280–1920px, pointer + keyboard). Existing mobile smoke guards may remain non-blocking unless a future milestone re-opens mobile scope.`

### Impact on Existing `360px` / `768px` Tests (CTO Decision Needed)
- `apps/web/tests/foundation.spec.ts` (`360px` and `768px` layout/axe tests) — **keep as non-breaking smoke** (cheap, ~6s) or downgrade to desktop-only.
- `apps/web/tests/labs.spec.ts` (bounds checks across `360/768/1280/1366/1440/1920`) — **keep** or focus new assertions on `1280–1920`.
- `apps/web/tests/v2-m01-studio.spec.ts` (`360px` zero-overflow + axe check) — **keep as regression guard** so desktop changes do not silently break readability.

---

## CTO Decisions (V2-M02-C Phase 0 — Approved)

- **Desktop-only scope applied:** Applied `§T4` wording to `PRD.md` (`U05`, `UX and success`, `Non-goals`) and `docs/ROADMAP.md` (`Scope control`); existing `360px`/`768px` overflow & axe tests (`foundation.spec.ts`, `labs.spec.ts`, `v2-m01-studio.spec.ts`) are kept as regression guards.
- **GSAP `3.15.1` — Conditional `ADOPT`:** Approved strictly for lazy-loaded choreography only (never touching `<svg>` or existing WAAPI elements). Mandatory gates: `0` initial-route gzip delta, lazy chunk `<= 30 KB` gzip, `prefers-reduced-motion: reduce` fully static, axe `0` violations, strict one-engine-per-element separation.
- **Lenis `1.3.32` — `REJECTED` on app routes:** Rejected due to measured scroll-parity failure (`160px` vs `800px` native across 5× `wheel(0, 160)`) and nested `data-lenis-prevent` friction. Spike [PR #19](https://github.com/abdulmueezdev/rescuenet/pull/19) stays open and unmerged as reference evidence.
- **Impeccable follow-ups deferred:** Root `PRODUCT.md` creation (`/impeccable init`) and `impeccable design-compact` (`design-md-sprawl` advisory) are deferred by CTO decision.
- **`CTO-63` registered:** Flaky keyboard CI (`V2-M01 PR-B: Keyboard-only journey from Home through resolved incident`) registered for tracking (added to `docs/CTO_ISSUES.md` in V2-M02-C Phase 1 after PR #21 merges).
