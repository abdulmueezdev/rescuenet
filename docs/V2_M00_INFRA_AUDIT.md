# RescueNet V2-M00-B — Cloud Infrastructure Status Audit

- **Task:** V2-M00-B (read-only audit + authorized `$0` preview DB restore)
- **Date:** 2027-01-01
- **Audit branch:** `audit/v2-m00-infra` (from `origin/feat/m06-ux-acceptance` @ `08c01a5802a4111dfce388bd1067fd6f8fc48ef1`)
- **CTO:** ChatGPT · **Owner:** Abdulmueez Shahid (`abdulmueezdev`)
- **Scope & guardrails:** `$0` spent; no plan upgrades; no production promotion; no env-var value changes; no WAF edits; `AI Bot`, `SkillPassport-X`, and all other unrelated projects untouched; no edits to `AImemory.md`, `CTO_ISSUES.md`, or Codex-owned files. All secrets, tokens, share parameters, JWTs, DSNs, env var values, and email addresses are redacted.

---

## Per-Provider Status Summary (VERIFIED 2027-01-01 vs DOCUMENTED 2026-12-15)

| Provider / Component | DOCUMENTED (2026-12-15) | VERIFIED (2027-01-01) | Cost / Plan | Delta / Notes |
|---|---|---|---|---|
| **Supabase (`abdulmueezdev`)** | `rescuenet-preview` (`jnpvopzpqlyatrmzzpjx`, `us-east-1`, PG `17.12.0.002`) `ACTIVE_HEALTHY`; `AI Bot` `ACTIVE_HEALTHY`; `SkillPassport-X` `INACTIVE` | Found `rescuenet-preview` **`INACTIVE`** (idle auto-pause) → authorized `$0` restore → **`ACTIVE_HEALTHY`** (`schema_rev="0004"`, RLS `true`, `0` security lints). `AI Bot` `ACTIVE_HEALTHY` (untouched); `SkillPassport-X` `INACTIVE` (untouched). | Free (`$0`, `2/2` active slots used) | Expected ~7-day idle pause occurred and was recovered cleanly. Zero free-tier slots remain for a separate production DB. |
| **Vercel `rescuenet-api`** | `prj_h4Qarqp53ub5m8dSgbEeBQfVrbNo`, `READY` @ `00530d8`, `ssoProtection: "all"`, `DATABASE_URL` set (preview) | Exists, `READY`, latest overall `08c01a5` (`feat/m06-ux-acceptance`) & `9ff457d` (`feat/m06-deployment-readiness`), `target: null`, `ssoProtection: "all"`, WAF `configured: false`, `0` runtime errors (7d & 1h post-smoke), `8` preview env vars (`0` production). | Hobby (`$0`) | Deployment SHAs advanced past Dec 15 `00530d8`. `DATABASE_URL` confirmed present (name only). |
| **Vercel `rescuenet-web`** | `prj_SrJCjABIXHRAOFQ9M7A6NINvvVAh`, `READY` @ `00530d8`, `ssoProtection: "all"`, Hobby WAF rule pending | Exists, `READY`, latest overall `08c01a5` (`feat/m06-ux-acceptance`) & `9ff457d` (`feat/m06-deployment-readiness`), `target: null`, `ssoProtection: "all"`, WAF `configured: false`, `0` runtime errors (7d & 1h post-smoke), `2` preview env vars (`0` production). | Hobby (`$0`) | Default domain is **`rescuenet-web-theta.vercel.app`** (drift vs `docs/M06.md` §7 assumption `rescuenet-web.vercel.app`). |
| **Hosted Preview Smoke** | 25-step Playwright + Axe passed @ `00530d8`; prior share link expired Dec 16 | Unauthenticated `302` → `https://vercel.com/sso-api` on all 3 preview `/api/v1/ready` URLs; authenticated `/api/v1/ready` **`200`** on all 3; fresh Chromium `create → cancel → reload` persisted on restored Supabase DB (`0` page errors, `0` Vercel runtime errors). | `$0` | Fresh 23h share link created for smoke (`_vercel_share` token redacted; stripped on redirect). |
| **Railway (`@abdulmueezdev`)** | `0` projects; `create-project` failed with expired trial | `0` projects; `get-bill` reports `trial plan` (`2027-01-01 → 2027-02-01`), `$0.00` usage/bill, `$5.00` nominal available credit, no paid plan, `(none)` invoices. | Trial / `$0` billed | Provisioning **not** retried (read-only). Historical expired-trial block remains unverified for live writes. |
| **GitHub Actions CI & PRs** | Run `#43` (`49616572410`) pushed for `08c01a5` | Run `#43` is **`completed / success`** (`3m24s`); **zero** newer runs exist. Open PR stack: `#6 → #7 → #8 → #9`. | GitHub free | `foundation.yml` does not trigger on PRs targeting `feat/m06-ux-acceptance`. |

---

## T1 — Supabase (`abdulmueezdev`, `wuukanudmveuydwvakqt`)

**Restore action:** `rescuenet-preview` (`jnpvopzpqlyatrmzzpjx`) was `INACTIVE` (consistent with Free-tier ~7-day idle pause after Dec 15). Per task authorization, restored **this project only** (`$0`, non-destructive) and polled until `status == "ACTIVE_HEALTHY"`.

| Project Name | Project ID | Region | PG Version | Pre-Audit Status | Post-Audit Status | Action Taken |
|---|---|---|---|---|---|---|
| `rescuenet-preview` | `jnpvopzpqlyatrmzzpjx` | `us-east-1` | `17.12.0.002` | `INACTIVE` | **`ACTIVE_HEALTHY`** | Restored (`$0`) |
| `AI Bot` | `rytuzllvczcvxbeykadi` | `ap-southeast-2` | `17.12.0.002` | `ACTIVE_HEALTHY` | `ACTIVE_HEALTHY` | None (untouched) |
| `SkillPassport-X` | `pbflmwgrriuolxhnwtid` | `ap-south-1` | `17.12.0.002` | `INACTIVE` | `INACTIVE` | None (untouched) |
| `abdulmueezdev's Project` | `cwvvxiwspwnkfeyyxjpp` | `ap-northeast-1` | `17.6.1.111` | `INACTIVE` | `INACTIVE` | None (untouched) |
| `Sovereign` | `pfswyconugxtmidkzccg` | `ap-south-1` | `17.6.1.127` | `INACTIVE` | `INACTIVE` | None (untouched) |
| `Scraper` | `cccsvrfqlnapjifnaykp` | `ap-northeast-1` | `17.6.1.127` | `INACTIVE` | `INACTIVE` | None (untouched) |
| `AI-Health-Coach` | `gvhszzielsrmjshwvftc` | `ap-southeast-1` | `17.6.1.141` | `INACTIVE` | `INACTIVE` | None (untouched) |

**Post-restore read-only DB checks (`jnpvopzpqlyatrmzzpjx`):**
- `alembic_version`: **`0004`** (matches `EXPECTED_SCHEMA_REVISION`)
- `all_public_rls_enabled`: **`true`**
- `demo_sessions`: `17` total (`0` active, `17` expired — expected after 17 days idle; bounded cleanup runs opportunistically on `POST /api/v1/sessions` or via `scripts/cleanup_sessions.py`)
- `get_advisors(type="security")`: **`0` lints** (`{"result":{"lints":[]}}`)
- Active Free-tier slots used: **`2 / 2`** (`AI Bot` + `rescuenet-preview`)

---

## T2 — Vercel (`Abdulmueez's projects`, `team_LgCJejwjgAp6pl4UGbyqx3ub`, Hobby)

- **Marketplace integrations:** `account` view `[]`, `project` view `[]`
- **Protection (both projects):** `ssoProtection: { enabled: true, deploymentType: "all" }`, `passwordProtection: false`, `trustedIps: false`
- **Firewall / WAF (both projects):** `get_firewall_config("active")` → `configured: false` (default firewall only; pending owner-dashboard custom `rate_limit` rule **not** attempted)
- **Runtime errors:** `0` across `7d` and `1h` (post-smoke) on both projects

### Deployments (`READY`, `target: null`, region `iad1`)

| Project | Scope | Deployment ID | Branch / SHA | Deployment URL / Branch Alias |
|---|---|---|---|---|
| `rescuenet-api` | Latest overall | `dpl_bPCgu9GsAzTfQFNXL25YZEyi3GMR` | `feat/m06-ux-acceptance` @ `08c01a5` | `https://rescuenet-db16d3io1-abdulmueezs-projects-99b2e67f.vercel.app` · alias `https://rescuenet-api-git-feat-m06-13e749-abdulmueezs-projects-99b2e67f.vercel.app` |
| `rescuenet-api` | Latest M06 branch | `dpl_84jGyJMztpLovd52irYF18Jp3fsM` | `feat/m06-deployment-readiness` @ `9ff457d` | `https://rescuenet-ak3quwtnt-abdulmueezs-projects-99b2e67f.vercel.app` · alias `https://rescuenet-api-git-feat-m06-7aff81-abdulmueezs-projects-99b2e67f.vercel.app` |
| `rescuenet-web` | Latest overall | `dpl_4BTAKSHKgEMkikhgcDtbnKmE2CdT` | `feat/m06-ux-acceptance` @ `08c01a5` | `https://rescuenet-n084w06fc-abdulmueezs-projects-99b2e67f.vercel.app` · alias `https://rescuenet-web-git-feat-m06-178069-abdulmueezs-projects-99b2e67f.vercel.app` |
| `rescuenet-web` | Latest M06 branch | `dpl_4AbqK3coSztMrMMPPB82BXN2RBEz` | `feat/m06-deployment-readiness` @ `9ff457d` | `https://rescuenet-5lke9zozr-abdulmueezs-projects-99b2e67f.vercel.app` · alias `https://rescuenet-web-git-feat-m06-c792e6-abdulmueezs-projects-99b2e67f.vercel.app` |

**Domain drift:** Default project domains are `rescuenet-api.vercel.app` and **`rescuenet-web-theta.vercel.app`** (`docs/M06.md` §7 assumed `rescuenet-web.vercel.app`).

### Environment Variable NAMES Only (`hiddenProductionEnvCount: 0` on both)

| Project | Env Var Name | Type / Visibility | Target | Presence / Note |
|---|---|---|---|---|
| `rescuenet-api` | `DATABASE_URL` | `sensitive` / `secret` | `preview` | Confirmed present (`id: zNyt0RmtaS8qo2Cc`; value never printed) |
| `rescuenet-api` | `AUTH_MISS_LIMIT` | `plain` | `preview` | Present |
| `rescuenet-api` | `ALLOWED_ORIGINS` | `plain` | `preview` | Present — unscoped preview var paired to `feat/m06-deployment-readiness` web alias (not `feat/m06-ux-acceptance`) |
| `rescuenet-api` | `COOKIE_SECURE` | `plain` | `preview` | Present |
| `rescuenet-api` | `DEMO_SESSION_TTL_SECONDS` | `plain` | `preview` | Present |
| `rescuenet-api` | `READY_RATE_LIMIT` | `plain` | `preview` | Present |
| `rescuenet-api` | `READ_RATE_LIMIT` | `plain` | `preview` | Present |
| `rescuenet-api` | `TRACE_RATE_LIMIT` | `plain` | `preview` | Present |
| `rescuenet-web` | `RESCUENET_API_BYPASS_SECRET` | `sensitive` / `secret` | `preview` | Confirmed present (value never printed) |
| `rescuenet-web` | `RESCUENET_API_URL` | `plain` | `preview` | Present — unscoped preview var paired to `feat/m06-deployment-readiness` API alias |

---

## T3 — Hosted Preview Smoke (Post-Restore)

**Unauthenticated SSO gate verification (`curl`):**
- `https://rescuenet-web-git-feat-m06-c792e6-abdulmueezs-projects-99b2e67f.vercel.app/api/v1/ready` → `HTTP/2 302` → `https://vercel.com/sso-api`
- `https://rescuenet-api-git-feat-m06-7aff81-abdulmueezs-projects-99b2e67f.vercel.app/api/v1/ready` → `HTTP/2 302` → `https://vercel.com/sso-api`
- `https://rescuenet-web-git-feat-m06-178069-abdulmueezs-projects-99b2e67f.vercel.app/api/v1/ready` → `HTTP/2 302` → `https://vercel.com/sso-api`

**Authenticated `/api/v1/ready` verification (`web_fetch_vercel_url`):**
- `rescuenet-web` (`feat/m06-deployment-readiness` proxy) → **`200 OK`** (`{"data":{"status":"ready"}}`, `x-robots-tag: noindex`, `cache-control: no-store`)
- `rescuenet-web` (`feat/m06-ux-acceptance` proxy) → **`200 OK`** (`{"data":{"status":"ready"}}`)
- `rescuenet-api` (`feat/m06-deployment-readiness` direct) → **`200 OK`** (`{"data":{"status":"ready"}}`)

**Fresh Chromium smoke (`1366×768`) on `feat/m06-deployment-readiness` web preview:**
- Old share link expired `2026-12-16T14:22:13Z`. `get_access_to_vercel_url` generated a fresh 23-hour share link (expires `2027-01-02T12:27:13Z`; token redacted). Redirect stripped `_vercel_share` cleanly and set `_vercel_jwt`.
- Inside authenticated browser context: `/api/v1/health` → `200` (`ok`), `/api/v1/ready` → `200` (`ready`), `/api/v1/topology` → `200` (`36` nodes, `34` links), `/api/other` → `404` (fail-closed proxy).
- Journey (`create → cancel → reload`): navigated to `/command` → `Start demo session` (`POST /api/v1/sessions` `201`) → `Report emergency` (`Medical`, `Hospital`, `4`, `V2-M00-B hosted smoke audit`) → `POST /api/v1/incidents` `201` → incident `/incidents/9ab42f0a-c631-4837-bf85-58f12a4329a9` rendered `Classified` (`v1`) → `Cancel incident` (`POST .../transition` `200`) → rendered `Cancelled` (`v2`) → `page.reload()` → `Cancelled` persisted from restored Supabase PostgreSQL.
- `api_responses`: `35` captured; `page_errors`: `0`; `console_errors`: `3` (strictly the expected `/api/other` `404` check plus two initial unauthenticated `GET /api/v1/session` `401` checks prior to starting the demo session).
- Post-smoke Vercel `get_runtime_errors(since="1h")`: `0` on `rescuenet-api`, `0` on `rescuenet-web`.
- **Screenshots:** [01-hosted-incident-created.png](evidence/v2-m00-infra/01-hosted-incident-created.png) (`Classified`, `v1`) · [02-hosted-incident-cancelled.png](evidence/v2-m00-infra/02-hosted-incident-cancelled.png) (`Cancelled`, `v2`, post-reload). Visually checked: zero leaked tokens, secrets, or personal data.
- **Note:** Full browser `create → cancel` was not executed on the `feat/m06-ux-acceptance` (`08c01a5`) preview because `ALLOWED_ORIGINS` is currently pinned to the `feat/m06-deployment-readiness` web alias (changing env vars is out of scope for this read-only audit).

---

## T4 — Railway (`@abdulmueezdev`, Read-Only)

- **Account:** `@abdulmueezdev` (`REGISTERED`, created `2026-06-08T10:35:48Z`)
- **Workspace:** `Abdulmueez Shahid's Projects` (`00ccc3a7-7871-4fcf-95d0-78d8cb9b5172`, personal, **`0` projects**)
- **Billing (`get-bill`):** `trial` plan, period `2027-01-01 → 2027-02-01` (`1.8%` elapsed), usage `$0.00`, bill `$0.00`, projected `$0.00`, nominal credits `$5.00` available (`$0.00` applied), agent limit `$5.00`, `0` invoices, no paid plan active.
- **Eligibility caveat:** Historical Dec 15 `create-project` failed with `"Your trial has expired. Please select a plan to continue using Railway."` Provisioning was intentionally **not** retried; live write eligibility remains blocked pending owner plan check if Railway is ever chosen.

---

## T5 — GitHub Actions CI & Open PR Stack

- **Target commit:** `08c01a5802a4111dfce388bd1067fd6f8fc48ef1` (`feat/m06-ux-acceptance`)
- **CI run #43:** [`49616572410`](https://github.com/abdulmueezdev/rescuenet/actions/runs/49616572410) — workflow `RescueNet checks`, event `pull_request`, status **`completed`**, conclusion **`success`**, elapsed `3m24s` (`2026-12-15T18:34:41Z → 18:38:05Z`), job `integration` (`152800047040`) — all steps green (tracked-file/snapshot check, API deps/lint, web checks/build, Flask browser checks, isolated PostgreSQL service/migrations/contract/browser persistence).
- **Newer runs:** **None** (run `#43` is the latest run on the repository).
- **Open PR stack:**
  1. PR `#6` — `feat/m04-command-center` (`7889dc5`) → `main` (ready for review)
  2. PR `#7` — `feat/m05-interactive-network-labs` (`6f35fc9`) → `feat/m04-command-center` (draft)
  3. PR `#8` — `feat/m06-deployment-readiness` (`9ff457d`) → `feat/m05-interactive-network-labs` (draft)
  4. PR `#9` — `feat/m06-ux-acceptance` (`08c01a5`) → `feat/m06-deployment-readiness` (draft)
- **Workflow trigger note:** `.github/workflows/foundation.yml` triggers only on PRs targeting `main`, `feat/m04-command-center`, `feat/m05-interactive-network-labs`, or `feat/m06-deployment-readiness` (and pushes to `main`). PRs targeting `feat/m06-ux-acceptance` (including this audit draft PR) do not automatically trigger CI.

---

## Blockers

### Preview Blockers
- **None for `feat/m06-deployment-readiness`:** Restored DB is `ACTIVE_HEALTHY`, `/api/v1/ready` is `200`, hosted `create → cancel → reload` passed, `0` runtime errors.
- **Minor preview caveat (`feat/m06-ux-acceptance`):** Unscoped preview `ALLOWED_ORIGINS` targets the `feat/m06-deployment-readiness` web alias (`...-c792e6-...`), so mutation smoke tests on `feat/m06-ux-acceptance` (`...-178069-...`) require either merging into `feat/m06-deployment-readiness`/`main` or adding a branch-scoped preview origin override.
- **Auto-pause risk:** Supabase Free-tier `rescuenet-preview` will pause again after ~7 days of inactivity unless used or periodically pinged.

### M06-B Production Release Blockers
1. **Ordered PR merges required:** `#6 → #7 → #8` (plus `#9` if included in release) into `main` after CTO review.
2. **Isolated production DB slot unavailable on current `$0` Supabase org:** `abdulmueezdev` is at **`2/2`** active Free-tier projects (`AI Bot` + `rescuenet-preview`). Options: separate free Postgres provider (e.g., Neon), Vercel Marketplace integration, pausing `rescuenet-preview` after sign-off, or paid upgrade (requires owner approval).
3. **Vercel Hobby WAF rule unconfigured:** `get_firewall_config("active")` is `configured: false` on both projects (agent MCP writes returned `403 forbidden: seawallConfig` on Dec 15).
4. **Production env vars & `ssoProtection` transition:** Zero `production` env vars exist yet; deploy from merged `main` first (`CTO-38` mitigation), then switch `ssoProtection` from `"all"` to `"preview"`.
5. **Production domain correction:** Plan against `rescuenet-web-theta.vercel.app` (or attach a custom domain) rather than `rescuenet-web.vercel.app`.
6. **Railway expired trial (conditional):** Only blocks if Railway is selected over Supabase/Neon for production hosting/DB.

---

## Exact Owner-Dashboard Actions Needed

1. **Vercel Dashboard → `rescuenet-web` → Firewall (before public M06-B launch):** Add the free Hobby custom WAF `rate_limit` rule scoping `/api/v1` (not configurable via agent MCP token).
2. **Vercel Dashboard → Share links (optional, for external reviewers):** Regenerate a shareable URL if reviewing after the current 23-hour link expires (`2027-01-02T12:27:13Z`), or use Vercel SSO login directly.
3. **GitHub → Ordered merge (when CTO approves):** Merge PR `#6 → #7 → #8` (and `#9` if approved) into `main`; do not promote feature branches directly to production.
4. **Database provisioning for M06-B production:** Choose one isolated production PostgreSQL path (since Supabase `abdulmueezdev` is at `2/2` active Free slots), apply Alembic `0001..0004` + `apps/api/migrations/grants.sql`, disable Supabase Data API / enable RLS if using Supabase, and add production-only env vars (`DATABASE_URL`, `ALLOWED_ORIGINS` using `https://rescuenet-web-theta.vercel.app`, `COOKIE_SECURE=true`, `RESCUENET_API_URL`, and `RESCUENET_API_BYPASS_SECRET` if needed) before redeploying from `main` and switching `ssoProtection` from `"all"` to `"preview"`.
5. **Railway Dashboard (only if choosing Railway):** Confirm billing/plan selection if the expired-trial error persists.

---

## Redacted Evidence Index

| File | Contents | Redaction Verified |
|---|---|---|
| [t1-supabase-status.json](evidence/v2-m00-infra/t1-supabase-status.json) | Org metadata, all 7 projects pre/post audit, `rescuenet-preview` restore result, `schema_rev="0004"`, RLS, session counts, `0` security lints | No DSNs, passwords, or keys |
| [t2-vercel-status.json](evidence/v2-m00-infra/t2-vercel-status.json) | Team/projects, deployments (`08c01a5` & `9ff457d`), protection/WAF/runtime errors, unauth `302` gate, env var **names/types/targets only** | No values, secrets, share tokens, bypass IDs, or email |
| [t3-hosted-smoke.json](evidence/v2-m00-infra/t3-hosted-smoke.json) | Authenticated endpoint checks, `create → cancel → reload` journey log, 35 API responses, console/page error counts | `_vercel_share`, cookies, and query strings stripped |
| [01-hosted-incident-created.png](evidence/v2-m00-infra/01-hosted-incident-created.png) | Viewport screenshot of synthetic incident created (`Classified`, `v1`) on restored hosted DB | Visually verified clean |
| [02-hosted-incident-cancelled.png](evidence/v2-m00-infra/02-hosted-incident-cancelled.png) | Viewport screenshot of synthetic incident after cancel + reload (`Cancelled`, `v2`) | Visually verified clean |
| [t4-railway-status.json](evidence/v2-m00-infra/t4-railway-status.json) | Handle, workspace (`0` projects), `get-bill` summary, historical expired-trial caveat | No email or credentials |
| [t5-ci-status.json](evidence/v2-m00-infra/t5-ci-status.json) | CI run `#43` (`49616572410`) green on `08c01a5`, zero newer runs, open PR stack `#6 → #7 → #8 → #9` | Public repo metadata only |
