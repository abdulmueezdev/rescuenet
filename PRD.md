# Product requirements | RescueNet

Version 1.0 · 2026-12-15 · CTO baseline · all features below are proposed unless marked observed.

## Problem and goals
Emergency departments need coordination, network reachability and controlled information sharing. The project proposal specifies separate subnets, DHCP, DNS/HTTP, FTP/email, NAT/PAT, static and dynamic routing, VLANs/ACLs and redundant links. The team allocation also requires a Python/Flask emergency engine and a dashboard. RescueNet demonstrates these in an isolated, repeatable educational scenario using a Cisco Packet Tracer network plus a hosted interactive replica and dispatch simulator. It cannot dispatch real responders.

**Primary users:** student demonstrator (operator), instructor (viewer/examiner), classmates (sandbox learners). All data is fictional; no live patient, emergency, phone or precise location data is collected. A public viewer may run an isolated disposable demo session but must not alter other sessions. No account creation is required for the MVP.

## Scope and priorities
| ID | Priority | Requirement and observable acceptance |
|---|---|---|
| N01 | P0 | Import and display the actual 36-node snapshot (33 packet-network devices, 3 auxiliary power devices) and 34 links; filter or collapse devices without changing underlying topology. |
| N02 | P0 | Four department sites, each with staff and operations VLAN/subnet; display actual gateways and VLAN labels; verify port assignments and trunk with Packet Tracer. |
| N03 | P0 | DHCP for all 16 workstations; 8 router pools and correct DNS/gateway; verify lease renewal per VLAN, including three known unconfigured PCs. |
| N04 | P0 | DNS, HTTP, FTP, SMTP/POP3 work in Packet Tracer within intended access policy; show configured service addresses and evidence. |
| N05 | P0 | OSPF area 0, static routes/default, PAT, extended ACL; positive and negative tests, routing table and translation evidence. |
| N06 | P0 | Demonstrate two existing high-cost backup router links; one branch uplink outage can reroute where possible; explicitly show core single points of failure. |
| A01 | P0 | Report incident with validated type, named demo site, affected count and hazard facts; receive persisted ID, severity and reasons. |
| A02 | P0 | Deterministic severity classification and department requirements; rules visible, no arbitrary AI decisions. |
| A03 | P0 | Simulate per-department notifications with pending/delivered/blocked/unreachable/acknowledged states and path traces; no real email/SMS. |
| A04 | P0 | Allocate resource units atomically, respect available capacity and reachability; never negative inventory or duplicate assignment. |
| A05 | P0 | Track incident lifecycle (reported, classified, dispatching, responding, resolved or cancelled), append-only timeline; release units once on terminal state. |
| A06 | P0 | Manual seeded emergency generation, pause/step/replay and reset of isolated sandbox only; reproducible outcomes with same scenario inputs. |
| U01 | P0 | Command center with open incidents, department statuses, availability, alerts and linked incident detail. Metrics derive from stored events and allocations. |
| U02 | P0 | Network explorer with packet paths, topology filters, device inspector, link toggles, ACL decisions and reachable/unreachable result. |
| U03 | P0 | Six interactive protocol labs (VLAN, DHCP, DNS/HTTP, FTP/email, OSPF/failover, NAT/PAT/ACL) with next/back, replay, pause, legend, explanation and trace. |
| U04 | P0 | Analytics: incidents by severity/type/status, resource usage, simulated response time, clear unit/denominator and empty states; data fetched from API. |
| U05 | P0 | Desktop/laptop-first keyboard-accessible UI (1280×720, 1366×768, 1440×900, 1920×1080), strict reduced motion, meaningful loading/error/retry states; no unrelated third-party calls. No new mobile-specific feature work in V2-M02+; preserve basic non-breaking readability (existing 360/768 overflow tests kept as regression guards). |
| D01 | P0 | Vercel frontend + Flask API + persistent Postgres deployment with isolated preview data and passing CI; provide final URL and commit SHA. |
| D02 | P0 | Git commits, PR review, `.pkt` demo, test evidence, diagrams, documentation and reproducible setup. |
| U06 | P1 | Isometric hero or one device cutaway, narrated case-file walkthrough, download synthetic report CSV. |
| U07 | P2 | Optional dedicated local Packet Tracer IPC/ExApp bridge, only if documented API, version and security validated; never required to finish P0. |

## Core journeys
**Report:** dashboard → Report emergency → validate → classify and show reasons → generate notifications → operator acknowledges/allocates → response → resolve → metrics update. If unreachable or insufficient resources, show pending shortage and retry only on explicit action or step. Never silently mark delivered.

**Network failure:** choose Hospital uplink → disable modeled HRouter–CentralSwitch edge → trace reroutes through PRouter if reachable → show new path and cost, then restore; contrast full core outage, which leaves services inaccessible. Independently run matching test in Packet Tracer; no dashboard toggle changes Packet Tracer.

**Learn:** open lesson → read prediction → advance one model-derived step → inspect protocol headers/route/decision → replay or try one parameter → explanation and short challenge. Use actual configured subnets and service addresses, label fictional packet values and educational simplifications.

## UX and success
A user can finish the report/dispatch/resolve journey without a tutorial. An instructor can demonstrate at least one permitted and one blocked flow, a successful DHCP exchange, DNS lookup, HTTP access, FTP staff-vs-operations policy, simulated SMTP/POP3, PAT and an OSPF failover plus a nonrecoverable outage. Target 100% of P0 tests passed with actual evidence; no fabricated telemetry. Test primary journeys at 1280×720, 1366×768, 1440×900, and 1920×1080 (desktop/laptop viewports); retain existing 360px and 768px overflow and axe tests as non-breaking regression guards; target WCAG 2.2 AA with zero automated violations and manual keyboard pass. Do not invest V2-M02+ milestone scope in new mobile layouts or touch gestures. Target normal API p95 under 1 s excluding documented cold start on a repeatable 20-request warmed synthetic demo; LCP target <=2.5 s on tested desktop/mobile profile; performance measured, not promised. All API mutations have validation, bounded input, ownership checks and conflict handling.

## Non-goals
No real emergency dispatch, medical advice, routing to real-world infrastructure, public incident reports, production SLA, real-time Packet Tracer telemetry claim, public account credentials, geolocation, autonomous incident decisions, unnecessary paid dependencies, or a 3D-first control panel. No third-party brand imitation or proprietary asset copying. No dedicated mobile-app parity, touch-first diagram gestures, or mobile layout redesigns for V2-M02+.
