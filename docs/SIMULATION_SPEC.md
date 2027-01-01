# Simulation and learning model

**Rule:** one calculation produces both the visible motion and readouts. All outputs are synthetic and labelled; actual Packet Tracer evidence is a separate source. No real alerts, sockets to actual addresses, patient data or routing control. No generative AI required.

## Emergency engine
Incident types `medical`, `fire`, `security`, `disaster`. Inputs: site from four demo sites, affected persons integer 0–100, `immediate_danger`, `hazard_active`, `infrastructure_blocked` booleans; optional short synthetic description max 200 characters (warn no personal data). Deterministic proposed teaching score: base medical=1, fire=2, security=1, disaster=2; affected 1–4 +1, 5–19 +2, >=20 +3; immediate danger +3; active hazard +2; blocked infrastructure +1. Score 0–2 LOW, 3–4 MEDIUM, 5–6 HIGH, >=7 CRITICAL. Return score breakdown; these are invented training rules, not medical triage or real emergency recommendations. Boundary tests at 0, 1, 4, 5, 19, 20 and all severity transitions.

| Type | Required response (proposed fictional rules) |
|---|---|
| medical | hospital ambulance x1; rescue team x1 if blocked |
| fire | fire engine x1 + rescue team x1; hospital ambulance x1 if affected >0 |
| security | police patrol x1; hospital ambulance x1 if affected >0 |
| disaster | rescue team x1 + fire engine x1 + hospital ambulance x1 + police patrol x1 |

If severity critical, add one unit of primary resource; combine duplicate resource demands; do not invent availability. Initial per-session sample inventory: hospital 4 ambulances, police 4 patrols, fire 3 engines, rescue 3 teams. Fictional units, not real resource counts. Each incident creates one pending notification per required department with required resource quantities. M02-B does not model delivery or reachability. Acknowledgment requires a notification already marked delivered by a future modeled mechanism; controlled component tests may establish that state directly in their disposable database. Pending, blocked and unreachable notifications do not allocate resources. M03 owns graph-based delivery, retry and network reachability. No M02-B test represents a complete network or public dispatch journey.

## State machines and transactions
Incident: REPORTED → CLASSIFIED → DISPATCHING → RESPONDING → RESOLVED. On create transaction record REPORTED then CLASSIFIED (response is classified). Dispatch enters DISPATCHING and allocates only demand attached to already acknowledged notifications. Move to RESPONDING only when all required notifications are acknowledged and all demand is allocated. Explicit resolution or cancellation releases resources exactly once. Cancel is allowed from any nonterminal state; resolved/cancelled are terminal. A failed dispatch can be partial; report shortages. Retrying allocates only unmet demand. Each transition checks expected incident version and appends events in the same transaction; invalid state returns 409. Acknowledgment is accepted only for an already delivered notification. M02-B creates no delivery, blocked, unreachable or retry state. Allocation has ACTIVE/RELEASED status with a release timestamp. Availability is capacity minus active allocation units. PostgreSQL locks resource pools in stable order and transactionally enforces capacity. Incident version increments per accepted mutation. Session event sequence remains monotonic across reset.

## Time and generation
Generate from seeded fixed templates (`medical_small`, `fire_multi`, `security`, `disaster_critical`); same seed, initial state, commands → identical event order and model values (DB IDs/time may differ). RNG in Python with documented algorithm/version and deterministic order. Real UTC created_at for audit; simulated seconds stored separately. The M02-B manual step accepts an expected session version and integer 1–60 seconds, commits one clock advance and one event, and runs no background timer or autonomous action. Replay consumes immutable trace, no new DB writes. Pause freezes animation only; reset clears caller's sandbox and restores seed data, not other sessions. Response-time metric = simulated first responding time minus reported simulated time for incidents that reached responding; unresolved/not responded excluded with count; no promise of real times.

### M02-A generator v1

For `POST /incidents/generate` with `{}`, encode `rescuenet-v1:{seed}:{index}` as UTF-8 using decimal integers without padding. Take the first byte of SHA-256 modulo four and select the corresponding row below, starting at zero. A supplied `seed` uses index zero for this request. A supplied `scenario` chooses a row directly. Each committed generation advances the session index once, including explicit selections. Reports, failed requests and retries leave it unchanged. Reset restores index zero with the original session seed.

| Scenario | Type | Site | Count | Danger | Active hazard | Blocked | Score |
|---|---|---|---:|---|---|---|---:|
| medical_small | medical | hospital | 1 | no | no | no | 2 |
| fire_multi | fire | hospital | 6 | yes | yes | no | 9 |
| security | security | police | 3 | yes | no | no | 5 |
| disaster_critical | disaster | rescue | 20 | yes | yes | yes | 11 |

The primary departments in this order are Hospital, Fire, Police and Rescue. The generator emits fictional inputs only. The same classifier handles manual and generated reports. M02-A ends with classification, pending notifications and two ordered events.

## Graph and routing
Input canonical snapshot: validate version, unique node/link IDs, endpoints, 34 links and hash; exclude isolated auxiliary power nodes. Session overlay `disabled_link_ids`, optional disabled device IDs if implemented, topology revision. Physical graph supports visualization and link-state toggles; not every physical connection is a valid L3 forwarding path. Build explicit L3 graph of router-to-router adjacencies: routers Central/H/P/F/R via shared backbone VLAN 100 only when corresponding uplinks and CentralSwitch path are active; model as broadcast network pseudo-node or clique with route expansion via switch. Direct H–P and F–R links cost 100 (observed); transit cost derive from recorded `show ip ospf interface` when available; until then use equal illustrative cost 1 and label. Use positive edge weights, heap Dijkstra with stable lexical tie break. Return nodes/links, cost, candidate path, unreachable reason, revision, model kind; source or dest site reachability includes local access and router. Model simple shortest paths, not IOS convergence, DR election, LSA aging, packet loss, full routing table or ACL emulator. Do not calculate default routes via ISP as if OSPF. For ISP trace add central static next hop and simulated PAT stage; no external network call. Show path switch hops, but cost at L3 segment granularity. If CentralSwitch or CentralRouter lost, services cannot be reached through backup pair alone. Evidence of actual failover comes from native PT. Include a route table exercise showing why OSPF beats AD150 static when same prefix exists; distinguish administrative distance from path cost.

### M03-A implemented model rules
- `apps/api/rescuenet/network_model.py` implements `PhysicalGraph` (33 packet nodes, 34 links, 3 excluded power devices) and `LogicalGraph` (5 OSPF Area 0 routers only). Layer 2 switches have no verified management IP in `cnproject.pkt` and are rejected (`422`) as routed IP endpoints (`CTO-21`); the 27 valid trace endpoints are the 6 routers, 16 PCs, and 5 servers.
- Backbone VLAN 100 edges (`CentralSwitch`) carry `cost = 1` (`cost_source = "illustrative_model"`); `link-33` (H–P) and `link-34` (F–R) carry `cost = 100` (`cost_source = "observed_config"`). Dijkstra breaks equal-cost ties lexically by `(dist, router_id)` and predecessor ID and expands physical hops without duplicating `CentralSwitch` links.
- Same-VLAN switch traffic routes via `local_l2` (cost 0); same-site cross-VLAN traffic routes via `local_router_on_a_stick` (cost 0, requires trunk `link-19`/`21`/`23`/`25`); `ISP`/`Internet` use `static_default` (`link-31`/`link-32`, avoiding CentralRouter hairpinning on `ISP <-> Internet`) or `ospf_plus_static_default` (`PT-08` simulated `8.8.8.0/24`).
- Outbound `CentralRouter:GigabitEthernet0/1` (`link-14` toward `192.168.50.0/24`) evaluates `SERVER-ACCESS` (`CTO-20`): requests normalize to `(transport_protocol, dst_ip, destination_port)` and match modeled ACL rules strictly on transport tuples (so `other_ip` `tcp/80 -> HTTP` matches identical rules to `http`), after explicit `PT-07` unsupported labels for TCP DNS fallback and passive FTP data. Permits UDP `.10:53`, TCP `.20:80`, TCP `.40:25/110`, TCP `.30:20-21` from operations VLANs (`11/21/31/41`), and diagnostic ICMP (`PT-04`); denies staff FTP and unmatched traffic.
- Trace and topology-state responses expose identical `model_provenance` (`source`, `snapshot_source`, `snapshot_sha256`, `runtime_verified`, `backbone_illustrative_cost`, `backup_observed_cost` — `CTO-22`). PC endpoints carry explicit `PT-01` (`dhcp_enabled=false` on `PStaff1`, `HOp2`, `POp2`) and `PT-02` (null snapshot IPv4 fields) assumptions. Department reachability evaluates `HTTP -> <DeptRouter>` and `HTTP -> <DeptOp1>` separately.

### M03-B notification delivery, acknowledgment & analytics rules
- Dispatch evaluates `pending` notifications sequentially by `department_id` via `trace_packet(net, "HTTP", <DeptOp1>, "icmp")` as an educational reachability proxy for a synthetic notification envelope (no real ICMP/SMTP/HTTP packets). Outcomes map cleanly (`permitted -> delivered`, `unreachable -> unreachable`, `blocked_by_acl -> blocked`, `unsupported -> 422`), persisting bounded `path_trace` (`<= 8192` bytes) and compact `notification_delivery_attempted` events without auto-acknowledging or auto-allocating on the initial dispatch.
- Blocked/unreachable notifications on nonterminal `dispatching` incidents support manual retries up to **5 attempts total** (`409 attempt_limit_reached` thereafter) against current session overrides.
- Acknowledgment evaluates the modeled return path `<DeptOp1> -> HTTP` (`icmp`): unreachable return paths return `409 ack_return_path_unavailable` while preserving historical `delivered` status and `path_trace`; successful ack records bounded `ack_trace` (`<= 4096` bytes) separately.
- Session event payloads for `notification_delivery_attempted` and `notification_acknowledged` retain the full corresponding `path_trace` / `ack_trace` snapshot alongside compact event metadata. These event values support per-attempt playback and exports after later retries or topology edits; UI pages the session event history and filters by incident. Older event payloads may omit a full trace, so playback uses only their recorded physical links and validates the sequence against the canonical snapshot. It does not invent missing hops or substitute today's route or disabled-link list.
- Incident playback is a visual reading of persisted evidence. A delivery follows `HTTP -> <DeptOp1>` and an acknowledgment independently follows `<DeptOp1> -> HTTP`; only a successful backend operation creates a packet trace. Failed deliveries stop before the destination. Playback does not make commands, allocate resources, or advance `sim_time_s` / `session_version`.
- Resource allocation checks current modeled department reachability inside the same locked transaction (`shortage_reason: "current_network_unreachable"` if disconnected), never revoking already allocated active units or historical acknowledgments when links fail afterward.
- `GET /api/v1/analytics` computes filtered SQL cohort metrics (`incidents`, `notifications`, `delivery_attempts` with denominator/rates, `response_time = responded_sim_s - reported_sim_s` returning `null` when `included_count = 0`) alongside current session state (`departments`, `topology_revision`, `sim_time_s`, `as_of`).

## Six interactive labs
Each returns `steps[]` with id, title, narration, highlighted nodes/links, packet metadata (fictional if not captured), metrics, decisions, and terminal outcome. Back/replay/pause are pure presentation; branch choices request new trace. Controls and model labels visible; unsupported behavior explicitly labelled.

| Lesson | Steps and parameters | Proof/outcome |
|---|---|---|
| VLAN | select staff/ops PC; access frame untagged → switch adds tag on trunk → G0/0 subinterface → route → destination | same VLAN local; routed inter-VLAN; broadcast isolation, not full security |
| DHCP | select PC and VLAN; Discover → Offer → Request → ACK; choose disabled client or exhausted demo pool | show lease mask/gateway/DNS, reject unavailable; port disabled is config issue, not packet loss |
| DNS + HTTP | request www.rescuenet.com → UDP 53 query/answer .20 → TCP handshake → HTTP GET/response | label resolved IP, success or blocked; distinguish DNS name and HTTP app |
| FTP + Email | choose staff/ops; server ACL first match for FTP control port 21; active data port 20 concept with limitation; SMTP send to .40, POP3 retrieve | staff denied, ops allowed subject to route; actual file transfer mode must be PT-tested |
| OSPF + failover | normal primary route → disable site uplink → recompute backup → restore; optional core outage | show observed backup links and modeled path cost; Dijkstra steps table; distinguish LSAs vs simplified model |
| NAT/PAT + ACL | choose two PCs and outbound TCP flow → translation on CentralRouter → ISP server → reply reverse translation; separately compare server ACL | two inside locals share outside global IP with different ports, modeled map; unauthorized server flow denied |

## Metrics, semantics and model tests
Analytics count incidents from SQL, not animation loops. Department status is `modeled_reachable`, `modeled_unreachable`, `unknown` plus current source label; resource availability is capacity minus active allocations. Incident stats use session scope, date filter on UTC and clear denominator. Synthetic timeline carries event ID and source. Test no path, alternate path, all links restored, duplicate keys, deterministic seeds, impossible transitions, repeated terminal release, concurrent allocation, same-origin session separation, stale topology revision. Test educational rules against actual snapshot; cross-check PT evidence but never substitute one for the other.

## Protocol lessons

Use one session overlay per trace. Replay indexes previously returned steps. The educational player clock never advances the emergency simulation. Stop application sequences on a failed transfer. Inspection of an ACL interface does not establish cable traversal.

| Lesson | Scenario | Model boundary |
|---|---|---|
| vlan | same, cross | Hospital access frames are untagged. The cross-VLAN path traverses link-19 twice through router subinterfaces. Broadcast separation alone does not deny routing. |
| dhcp | 16 saved workstation IDs | Local router and pool, broadcast DORA example, directed renewal explanation. ICMP path lookup supplies local cable order only. No address allocation. Disabled clients initiate no Discover. |
| dns-http | web, tcp-dns | Query www.rescuenet.com at 192.168.50.10, then illustrate the handshake and HTTP at .20 when permitted. TCP DNS tests transport-specific policy. |
| ftp-email | operations, staff, mail, passive | Compare control at .30, illustrative active reverse connection from TCP 20, unsupported passive negotiation, SMTP 25 and POP3 110 at .40. No file or mail transfer. |
| ospf | hospital, fire | HTTP to HOp1 or FOp1. Render actual relaxation, settled nodes and predecessors. Normal cost 1 is illustrative. Direct backup cost 100 is configured. Administrative distance compares sources for equal prefixes. No native convergence simulation. |
| nat-acl | pat, operations, staff | PAT uses synthetic inside sockets and ports 40001/40002 on the saved outside address, plus reverse lookup. Separate scenarios inspect outbound SERVER-ACCESS for FTP. The simulated Internet device receives no external traffic. |
