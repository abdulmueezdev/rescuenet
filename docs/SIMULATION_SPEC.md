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

If severity critical, add one unit of primary resource; combine duplicate resource demands; do not invent availability. Initial per-session sample inventory: hospital 4 ambulances, police 4 patrols, fire 3 engines, rescue 3 teams. Fictional units, not real resource counts. Each incident creates one notification per required department with required resource quantities. Central command is modelled as originating at HTTP (server .20); notification transport is an application-level logical message over a simulated allowed path, **not a claim of SMTP/PAT delivery**. To demonstrate actual email protocol separately use the EMAIL server and Packet Tracer clients. Model notifications path reachability independent of protocol labs; direction, endpoint and assumptions stated. If route unavailable, notification is unreachable, remains unallocated; retry after restore explicitly. If available mark simulated delivered; manual acknowledgment then eligible for dispatch. `blocked` reserved for modeled ACL denial, not fabricated firewall outcomes.

## State machines and transactions
Incident: REPORTED → CLASSIFIED → DISPATCHING → RESPONDING → RESOLVED. On create transaction record REPORTED then CLASSIFIED (response is classified). Start dispatch evaluates notifications and allocations, enters DISPATCHING. Move to RESPONDING only when all required notifications are acknowledged and all demands allocated. Explicit resolve/cancel releases resources exactly once. Cancel allowed from any nonterminal state, not resolved; resolved/cancelled terminal. A failed dispatch can be partial; list shortages, never hide them. Retrying allocates only unmet demand. Each transition checks expected version and appends event in same transaction; invalid state returns 409. Notification: PENDING → DELIVERED/BLOCKED/UNREACHABLE → ACKNOWLEDGED only if delivered; retry pending/blocked/unreachable, never repeat acknowledged. Allocation has ACTIVE/RELEASED with release timestamp. No double decrement/increment; lock rows in stable order and use capacity check. Incident version increment per accepted mutation. Maintain event sequence per session.

## Time and generation
Generate from seeded fixed templates (`medical_small`, `fire_multi`, `security`, `disaster_critical`); same seed, initial state, commands → identical event order and model values (DB IDs/time may differ). RNG in Python with documented algorithm/version and deterministic order. Real UTC created_at for audit; simulated seconds stored separately; each manual tick increments bounded simulated time (default 5 seconds) and optionally advances one explicit scheduled action, no background tasks. Replay consumes immutable trace, no new DB writes. Pause freezes animation only; reset clears caller's sandbox and restores seed data, not other sessions. Response-time metric = simulated first responding time minus reported simulated time for incidents that reached responding; unresolved/not responded excluded with count; no promise of real times.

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
