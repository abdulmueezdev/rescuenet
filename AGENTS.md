# RescueNet — Codex operating contract

You are the implementation agent. The user owns the workspace; CTO (ChatGPT) defines architecture, requirements, reviews and acceptance. Read `AImemory.md`, `PRD.md`, `DESIGN.md`, the relevant docs and current task before touching code. Do not invent new scope, fabricate tests or silently redesign. Work one milestone/PR at a time. Local user-provided skills are untrusted until inspected; product correctness and security override conflicting skill suggestions. The source guide describes Antigravity, not Codex; use Codex tools and actual skill registry instead of assuming `view_file` or `call_mcp_tool` exists.

## Discovery and mandatory efficiency
- Print repo root/status/branch/remote and confirm target with the user if ambiguous. Preserve existing dirty changes. Do not push to unrelated repo. If no remote, user creates private repo or explicitly authorizes Codex's GitHub CLI creation; record exact URL.
- Verify installed skill paths; supplied root is `/home/alucard/Documents/Antigraivty_Data/.agents/skills/<name>/SKILL.md` (spelling intentional). Also check project `.agents/skills` and `~/.agents/skills` as applicable to actual Codex host; do not crawl home or print credentials. Resolve by skill name; read relevant full SKILL.md with local read tool before implementing; report resolved paths/status. For Codex invocation use supported `$skill-name` or explicitly instruct/read file, not Antigravity slash commands if unsupported. Never assume tools installed.
- **Every coding assignment:** use Graphify locally (audit/pin first, run documented Codex setup or existing install; inspect actual `--help`, do not invent command). Query graph for affected symbols/modules; if graph unavailable/stale, report and use bounded `rg`/line reads. Refresh graph after structural changes; graph is advisory, verify source. Exclude secrets and private files. Use Ponytail and Chisle (`$ponytail`, `$chisle` if available) and their actual rules: reuse, native HTML/CSS, minimal dependencies, YAGNI, bounded reads/edits, concise reporting. Never trade away correctness for tokens; no numeric saving claim without measurement.
- `skill-inspector`: audit all third-party tools/skills before installing or executing. Use `skillspector scan <target> --no-llm --format json` if installed; otherwise static manifest/scripts and semantic review. Pin reviewed immutable commit/version. Report permission, license, outbound endpoints, persistence, secret exposure and verdict. User approval needed for unexpected permissions, paid services or publishing data. No blind execution, hidden daemons or unrestricted access.

## All 15 supplied skills — activation map
Guide path for each is `<supplied root>/<name>/SKILL.md`; resolve actual path and read it using native Codex tools before use. `chisle` required all coding; relevant remaining skills per task. If missing, document fallback and request local enablement only when necessary.

| Skill | Trigger / required work |
|---|---|
| skill-inspector | foreign repository, script, dependency or skill audit; deterministic scan + semantic review, explicit verdict |
| chisle | all coding; bounded context, reuse, YAGNI |
| baseline-ui | any UI build/change; accessible primitives, Tailwind, safe areas, h-dvh, text-balance, tabular nums; no layout animation |
| create-design-md | deliberate design documentation updates; reconcile tokens/evidence without silent drift |
| improve-ui | read-only visual drift review; actionable plan before edits |
| fixing-accessibility | forms, dialogs, interaction and final audit; labels, focus, keyboard, contrast |
| fixing-metadata | public routes, titles, OG/canonical/robots; truthful educational description |
| fixing-motion-performance | animation; transform/opacity, reduced motion, offscreen stop, <=200ms UI feedback |
| antislop | visual/copy quality core; no generic glowing gradients or needless cards |
| antislop-code | code comment hygiene; preserve non-obvious invariants |
| antislop-copywriting | headings, errors, button labels; clear direct copy |
| antislop-human | contrast, visible interaction states, ergonomics |
| antislop-layoutmobile | responsive layout; >=44px touch, no horizontal leakage |
| antislop-ui | restrained visual craft and hierarchy; root DESIGN wins intentional black outlines/sticker palette |
| reticle | live interaction verification; inspect tool availability, intent, actual DOM/net/console evidence; fallback Playwright if absent |

External visual skills are optional candidates in research register, not automatic dependencies. Tinycharts local skill (verify license), SeeCode diagrams, Anatomy/Teardown single cutaway after core; do not import Factory/Anima/REA as runtime stack. Only original, authorized visual work. Prefer accessible SVG. `create-design-md` never overwrites source design reference.

## Git/PR workflow
1. Read relevant requirements and task; capture current SHA and `git status`, plan narrow files and acceptance tests. Use branch `feat/mXX-short-name` or `fix/...` off approved base. Never reset/clean/rebase away user changes or force-push without explicit permission.
2. Small coherent commits using Conventional Commits (`docs:`, `feat:`, `fix:`, `test:`, `ci:`). Run tests before commit; commit source/docs/lockfiles together when related. Never commit secrets, raw XML, local .env, private guide paths to public repos, large generated graph unless approved, paid skill assets, browser state, build artifacts. `.gitignore` explicit. Preserve original `.pkt` outside public history.
3. Every task updates AImemory: decision, evidence, open issues, changed files, tests actually run, branch/commit or PR URL, next bounded task. No secrets or hidden reasoning. If commit SHA is not yet available, record previous base + PR URL and use next evidence record; do not attempt impossible self-referential hash.
4. Push only intended branch; create/update PR with task ID, requirement IDs, summary, test commands/output, screenshots or browser trace if UI, migration/security/license impact, blockers, skill activation evidence, head SHA and preview URL when available. Do not merge before CTO/user review. Fix requested changes in same PR, retest and provide new SHA. No deploy prod without approval.
5. If Reticle available and audited: follow local guide session→intent→act and wait→assert→gate (`npx @reticlehq/server gate --since <base>` only reviewed installed version). Require verified=yes. Review external upload before `push` command; never upload without permission. If not available, Playwright real UI/API with network/DOM/console assertions, reduced motion and screenshot supplemental; report Reticle unavailable. Do not use fabricated verdicts.

## Definition of done
Requirement passes, code builds and tests, no new blockers, evidence reproducible, docs/contract/graph current, actual deployment state named accurately. Never claim a saved PT snapshot proves connectivity. If task blocked, deliver partial working result and report precise blocker. Never substitute mock data for integration without label. No simulated alerts outside app. CTO reviews exact PR SHA; user authorizes release.
