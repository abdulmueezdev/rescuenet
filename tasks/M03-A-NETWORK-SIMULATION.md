# M03-A · Deterministic network routing, topology overlays and packet traces

**Authorization:** CTO approved M02-B / M02-B-R1 head `e2f81cc17a5b95aac5506f67f7424afaefb2696f`, merged by owner/CTO in [PR #3](https://github.com/abdulmueezdev/rescuenet/pull/3) at `d19a389ab2d9ef2493fff099294711218e95c5cd`. Branch `feat/m03-a-network-simulation` starts from that baseline. Stop at a reviewable PR (expected PR #4). Do not merge or begin M03-B without separate CTO authorization.

## Scope and acceptance

- Preserve the existing Flask application factory, PostgreSQL/Alembic schema (`0001`, `0002`), M00 React/Vite frontend, original `cnproject.pkt` (`2bf38805c02801c3adcd8134d305d4dd4531776e737d99e37d3c0a85f6affd1d`), and both canonical snapshot copies (`818ebc165dd9a0eb109a1d30a6cc11748b912ee0bc0538f55a5d12b206091fd9`). Use Python stdlib only (`dataclasses`, `heapq`, `ipaddress`, `collections`, `re`); do not add NetworkX, packet-capture libraries, Reticle SDK, or visual dependencies.
- Implement two distinct graph models derived from the canonical snapshot in `apps/api/rescuenet/network_model.py`:
  - **Physical graph:** 33 packet-network devices and 34 physical links, excluding the 3 auxiliary power devices from routing, tracking VLAN subinterfaces, switch access/trunk ports, server IPv4 addresses, backup link attributes, and `CentralRouter:GigabitEthernet0/1` `SERVER-ACCESS` ACL attachment.
  - **Logical Layer 3 graph:** OSPF Area 0 adjacencies over the 5 OSPF routers (`CentralRouter`, `HRouter`, `PRouter`, `FRouter`, `RRouter`), explicitly modeling shared backbone VLAN 100 (`CentralSwitch`, illustrative model cost `1` when required uplinks are enabled) and direct backup links (`link-33` H–P, `link-34` F–R, observed OSPF cost `100`). Model `ISP` / `Internet` static routing separately from OSPF.
- Implement deterministic Dijkstra (`heapq`, stable lexical tie-breaking, explicit predecessor tracking, unreachable handling, physical expansion without double-counting backbone links, and structured `dijkstra_steps`).
- Implement modeled `SERVER-ACCESS` outbound ACL evaluation on `CentralRouter:GigabitEthernet0/1` (`192.168.50.0/24`), supporting UDP DNS (`53`), HTTP (`80`), SMTP (`25`), POP3 (`110`), operations-only FTP (`20`–`21` permitted from operations VLANs, denied from staff VLANs/others), ICMP, implicit `other_ip` deny, and explicit `unsupported` outcomes for TCP DNS and passive FTP data (`PT-07`). Label `PT-01`/`PT-02` missing DHCP leases and `PT-08` simulated `8.8.8.8` explicitly in `model_assumptions`.
- Implement authenticated session-scoped topology endpoints in `apps/api/rescuenet/network.py`:
  - Preserve `GET /api/v1/topology` (`saved_packet_tracer_snapshot`, `runtime_verified: false`).
  - `GET /api/v1/topology/state`: session-scoped overlay, sorted `disabled_links`, `topology_revision`, and snapshot/model provenance (`CTO-06`).
  - `PATCH /api/v1/topology/links/{id}`: full mutation security (`CTO-14`: origin, CSRF, cookie, `Idempotency-Key`, `expected_revision`, quota, rollback), no-op handling when state matches, ordered `topology_link_disabled` / `topology_link_restored` events, narrow `topology_overrides` runtime grants.
  - `POST /api/v1/network/trace`: authenticated, origin/CSRF-validated, PostgreSQL `SET TRANSACTION READ ONLY` non-mutating trace endpoint returning bounded route, cost, ACL, assumptions, and visualization steps.
  - Derive `/departments` `reachability` (`modeled_reachable` / `modeled_unreachable`), `router_reachable`, `endpoint_reachable`, `representative_origin`, `representative_endpoint`, `route_cost`, `uses_backup`, and `reachability_source` from the active session overlay.
- Resolve **CTO-06** (snapshot vs model provenance/revision), **CTO-14** (complete `PATCH` security + query guard), **CTO-16** (canonical route identity supporting non-UUID parameters and HTTP methods while preserving M02-A/M02-B `POST` keys), and **CTO-17** (reset clears caller's `topology_overrides`, advances `topology_revision` monotonically, tombstones stale receipts, and serializes with `PATCH`).

## Out of scope (deferred to M03-B / later)

- Notification delivery, retries, `blocked`/`unreachable` notification transitions, stored `path_trace` on notifications, dispatch/allocation routing integration, and `/analytics` belong to **M03-B**.
- Do not modify pending notifications automatically when links change, and do not add any notification status-setting endpoint.
- Native Packet Tracer verification (`M01`), frontend dashboard/labs (`M04`/`M05`), and cloud deployment (`M06`) remain separate milestones.
