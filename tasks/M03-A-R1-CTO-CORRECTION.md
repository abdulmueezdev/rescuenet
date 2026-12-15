# Task M03-A-R1 — CTO Correction & Permanent Creative Skills Registry

- **Branch:** `feat/m03-a-network-simulation`
- **Pull Request:** `https://github.com/abdulmueezdev/rescuenet/pull/4`
- **Previous Reviewed Head:** `1e36fc7d7ddd662a3188dd8ddb9df701a096be66`
- **Base (`main`):** `d19a389ab2d9ef2493fff099294711218e95c5cd`
- **Status:** Authorized repair in progress before PR #4 approval; M03-B remains not started.

## Scope & Acceptance Criteria

1. **CTO-18 — Consistent topology revision & overlay snapshots:**
   - Establish `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY` before the first session/authentication query on read-only endpoints (`POST /api/v1/network/trace` and authenticated GETs such as `/api/v1/topology/state` and `/api/v1/departments`).
   - Prove via deterministic `threading.Event` PostgreSQL concurrency tests that concurrent `PATCH /api/v1/topology/links/{id}` and `POST /api/v1/session/reset` cannot split `topology_revision` from `topology_overrides`, and traces write zero session/event/counter mutations.
2. **CTO-19 — Safe canonical route identity handling:**
   - Replace raw `re.sub` backreference-prone replacement in `route_identity()` (`apps/api/rescuenet/sessions.py`) with `ROUTE_PARAM_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")`, literal callback replacement (`lambda _, v=text: v`), and a 256-character length limit returning `404 not_found`.
   - Verify URL-encoded backslashes (`%5C1`, `%5Cg%3C1%3E`), spaces, `$`, oversized >64-char link IDs, and unknown link IDs return `404`, never `500`, while preserving UUID handling and distinct link idempotency keys.
3. **CTO-20 — Accurate modeled ACL transport tuple semantics:**
   - Normalize requests in `normalize_protocol()` to `(mode, transport_protocol, port)` and evaluate `SERVER-ACCESS` strictly on `(transport_protocol, src.subnet, dst.address, port)` after explicit PT-07 unsupported labels (`dns/tcp`, `ftp/passive_data`).
   - Expose `transport_protocol` and `destination_port` in `AclDecision` (`apps/api/openapi.json` and trace responses).
   - Verify equivalent tuples (`http/tcp/80` vs `other_ip/tcp/80`, `dns/udp/53` vs `other_ip/udp/53`, `smtp/25`, `pop3/110`, `ftp/20-21`) produce identical ACL decisions, contradictory port/transport pairs (`http/443`, `dns/udp/80`, `http/tcp/53`) are denied, reverse return flows remain `not_applicable`, and permitted traces clearly note L7 handshake/delivery is unverified.
4. **CTO-21 — Infrastructure endpoint semantics:**
   - Reject Layer 2 switches (`CentralSwitch`, `HSwitch`, `PSwitch`, `FSwitch`, `RSwitch`, `SSwitch`) as routed `trace_packet()` endpoints (`422`), removing `_backbone_switch_attachment()`.
   - Preserve router-on-a-stick inter-VLAN traversal (`local_router_on_a_stick`) and route `ISP <-> Internet` via `link-32` (`static_default`) without CentralRouter hairpinning.
   - Verify all `27 x 26` valid endpoint pairs across baseline and major failure modes (`link-26`, `link-28`, `link-30`, `link-14`) satisfy physical adjacency, active-link, and zero-unexpected-hairpin invariants.
5. **CTO-22 — Unified `model_provenance` contract:**
   - Share `model_provenance()` across `/api/v1/topology/state`, `/api/v1/network/trace`, `apps/api/openapi.json`, `docs/API_AND_DATA.md`, and `docs/M03-A.md` (`source`, `snapshot_source`, `snapshot_sha256`, `runtime_verified`, `backbone_illustrative_cost`, `backup_observed_cost`).
6. **Permanent Creative Skills Registry & Governance:**
   - Establish `docs/CREATIVE_SKILL_REGISTRY.md` covering Graphify, Chisle, Ponytail, all 15 supplied Antigravity skills, all 8 creative repos/references (A–H), and verified MCPs.
   - Update `AGENTS.md` to require consulting `docs/CREATIVE_SKILL_REGISTRY.md` before any M04/M05 creative/UI/animation work.
