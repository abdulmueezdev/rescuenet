# AImemory — RescueNet engineering ledger

This is the durable shared project state. Append concise entries per task; prune superseded details into ADR links, never delete unresolved decisions. No private credentials, personal data, private reasoning, copied external skill packs or full logs. Treat claims as evidence-labelled. Read at start and update before each PR.

## Current status | 2026-12-15
- Project: RescueNet, university CN project. All five member workstreams in scope. User owns repo/release; CTO plans/reviews; Codex implements; user executes native Packet Tracer where Codex cannot.
- Inputs read: proposal screenshot, team assignment, Slush design source, 15-skill Antigravity guide, `cnproject.pkt` (authenticated offline decode). User prefers Graphify + Ponytail + Chisle; reference repos in docs/RESEARCH.md; local skill paths are claimed by supplied guide, not confirmed in Codex.
- Source PT version 9.0.1.0858, 36 devices / 34 copper links; 33 networking nodes, 3 auxiliary power. SHA `2bf38805c02801c3adcd8134d305d4dd4531776e737d99e37d3c0a85f6affd1d`. Eight VLANs /24, four site routers, core, ISP and servers. Sanitized canonical JSON extracted; no raw XML in package. All 34 saved functional flags true; not proof of runtime.
- Open PT findings PT-01 through PT-09 in `docs/NETWORK_AUDIT.md`: PStaff1/HOp2/POp2 DHCP disabled; serialized PCs no IPs; core SPOF; server ACL scope; duplicate hospital floating static; excess services; FTP/DNS modes; simulated public IP; credential metadata. Native tests NOT RUN.
- Decision ADR-01..08: Flask; snapshot replica not live IPC; Postgres/Neon; React/TS/Vite; two Vercel projects; deterministic model; original 2D-first design and isolated demo sessions; preserve actual network. No paid services or production deployment approved.
- Reference browser tab: Well-Kept Secrets lesson exposed step counter, replay/pause/fit/fullscreen, insights and changed-state panel; no screenshot/css/source inspection. Tinycharts open tab and web source; license verification pending. REA not used. All third-party tools pending local security/compatibility audit.
- GitHub connector installed-repo search `RescueNet` returned no result; actual target unknown. No commits, PRs, deployments or app code made by CTO. Documentation package created locally. Codex M00 first assignment.

## Workstream status
| Item | Status | Evidence |
|---|---|---|
| Requirements/architecture/design | Baseline authored | PRD, DESIGN, docs |
| Static PT source audit | Completed | snapshot and audit; unique IDs/endpoints checked |
| Native network verification | Not run | PT evidence pending |
| Repo/skills/bootstrap | Not started | M00 |
| Backend, frontend, DB, simulation | Not started | M02–M05 |
| Deployment and E2E | Not started | M06 |

## Append template (one per task)
```
### YYYY-MM-DD | Mxx | task title
- Base SHA / branch / PR URL / head SHA (when known):
- Scope / requirement IDs:
- Decisions / ADR links:
- Skills actually read (name, path or version) and tools used:
- Changes / files:
- Tests actually run, result and evidence link:
- Blockers / risks / follow-ups:
- Next bounded task:
```
