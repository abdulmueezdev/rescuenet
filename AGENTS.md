# RescueNet — Implementation agent operating contract

You are the implementation agent (Google Antigravity or Codex). The user owns the workspace; CTO (ChatGPT) defines architecture, requirements, reviews and acceptance. Read `AImemory.md`, `PRD.md`, `DESIGN.md`, the relevant docs and current task before touching code. Do not invent new scope, fabricate tests or silently redesign. Work one milestone/PR at a time. Local user-provided skills are untrusted until inspected; product correctness and security override conflicting skill suggestions. Use your active agent's native file, shell and MCP tools (`read_file`, `edit_file`, `write_file`, `run_command`, `call_mcp_tool` in Antigravity; native read/edit/shell tools in Codex) and verify actual skill and MCP availability rather than assuming any tool exists.

## Discovery and mandatory efficiency
- Print repo root/status/branch/remote and confirm target with the user if ambiguous. Preserve existing dirty changes. Do not push to unrelated repo. If no remote, user creates private repo or explicitly authorizes GitHub CLI creation; record exact URL.
- Verify installed skill paths; supplied root is `/home/alucard/Documents/Antigraivty_Data/.agents/skills/<name>/SKILL.md` (spelling intentional). Also check project `.agents/skills` and `~/.agents/skills` as applicable to the active host; do not crawl home or print credentials. Resolve by skill name; read relevant full `SKILL.md` with `read_file` / local read tool before implementing; report resolved paths/status. Use the active host's skill trigger syntax (`/name`, `[Skill: name]`, or `$skill-name`) and never assume tools installed.
- **Every coding assignment:** use Graphify locally (audit/pin first, run existing install such as `graphify update . --no-cluster`, `graphify explain`, `graphify query`, `graphify path`; inspect actual `--help`, do not invent commands). Query graph for affected symbols/modules; if graph unavailable/stale, report and use bounded `rg`/line reads. Refresh graph after structural changes; graph is advisory, verify source. Exclude raw `.pkt` files, secrets and private files. Use Ponytail and Chisle (`chisle` / `ponytail` as available) and their actual rules: reuse, native HTML/CSS, minimal dependencies, YAGNI, bounded reads/edits, concise reporting. Never trade away correctness for tokens; no numeric saving claim without measurement.
- `skill-inspector`: audit all third-party tools/skills before installing or executing. Use `skillspector scan <target> --no-llm --format json` if installed; otherwise static manifest/scripts and semantic review. Pin reviewed immutable commit/version. Report permission, license, outbound endpoints, persistence, secret exposure and verdict. User approval needed for unexpected permissions, paid services or publishing data. No blind execution, hidden daemons or unrestricted access.

## All 15 supplied skills — activation map
Guide path for each is `<supplied root>/<name>/SKILL.md`; resolve actual path and read it using `read_file` / native local read tools before use. `chisle` required all coding; relevant remaining skills per task. If missing, document fallback and request local enablement only when necessary.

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

**Mandatory Creative Registry Rule (M04/M05+):** Consult [docs/CREATIVE_SKILL_REGISTRY.md](docs/CREATIVE_SKILL_REGISTRY.md) before any creative UI, animation, or visualization work. Check installed `SKILL.md` paths, license limits (including Tinycharts personal-use bounds), `NOT INSTALLED` statuses, and MCP data-privacy boundaries before proposing or activating external visual repositories. External visual skills are optional candidates in research register, not automatic dependencies. Prefer original, authorized, accessible SVG driven strictly by RescueNet's backend simulation; do not import Factory/Anima/REA as runtime stacks. `create-design-md` never overwrites source design reference.

## Git/PR workflow
1. Read relevant requirements and task; capture current SHA and `git status`, plan narrow files and acceptance tests. Use branch `feat/mXX-short-name` or `fix/...` off approved base. Never reset/clean/rebase away user changes or force-push without explicit permission.
2. Small coherent commits using Conventional Commits (`docs:`, `feat:`, `fix:`, `test:`, `ci:`). Run tests before commit; commit source/docs/lockfiles together when related. Never commit secrets, raw XML, local .env, private guide paths to public repos, large generated graph unless approved, paid skill assets, browser state, build artifacts. `.gitignore` explicit. Preserve original `.pkt` outside public history.
3. Every task updates AImemory: decision, evidence, open issues, changed files, tests actually run, branch/commit or PR URL, next bounded task. No secrets or hidden reasoning. If commit SHA is not yet available, record previous base + PR URL and use next evidence record; do not attempt impossible self-referential hash.
4. Push only intended branch; create/update PR with task ID, requirement IDs, summary, test commands/output, screenshots or browser trace if UI, migration/security/license impact, blockers, skill activation evidence, head SHA and preview URL when available. Do not merge before CTO/user review. Fix requested changes in same PR, retest and provide new SHA. No deploy prod without approval.
5. If Reticle MCP is available, audited and wired for the active UI task: follow the local guide (`reticle_session` → `reticle_look` / `reticle_act_and_wait` → `reticle_assert` → `npx @reticlehq/server gate --since <base>` where audited). Require `verified: "yes"`. Do not install the Reticle SDK or run external `push` uploads without explicit authorization. If Reticle is unavailable or not wired (e.g., backend-only repairs), run Playwright real UI/API with network/DOM/console assertions, reduced motion and axe checks, and report Reticle status truthfully. Do not use fabricated verdicts.

## Definition of done
Requirement passes, code builds and tests, no new blockers, evidence reproducible, docs/contract/graph current, actual deployment state named accurately. Never claim a saved PT snapshot proves connectivity. If task blocked, deliver partial working result and report precise blocker. Never substitute mock data for integration without label. No simulated alerts outside app. CTO reviews exact PR SHA; user authorizes release.

## M05 continuity

Follow [the takeover record](docs/CODEX_TAKEOVER_AUDIT.md), [issue register](docs/CTO_ISSUES.md) and [M05 evidence](docs/M05.md). Record reproducible findings with impact, source, expected behavior, status, dependency and verified fix. Continue independent work while review is pending. M05 is authorized as a draft stacked on corrected PR 6. Reconcile with accepted main after review without rewriting shared history. Preserve revision-bound playback and historical dispatch evidence. M01 and M06 remain separate gates.
