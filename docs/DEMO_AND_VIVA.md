# Demo and viva runbook

The two applications are different environments. Explain upfront: Packet Tracer proves network behavior, website reproduces selected networking logic with snapshot and synthetic emergency data; no direct telemetry currently. Have offline local fallback (native PT file, local web/API/DB, screenshots and recorded proof if internet unavailable); do not present recorded results as live.

## Suggested 10–12 minute demonstration
1. **Problem/architecture:** show four emergency departments and layered design. Explain staff/operations separation, core and backup links. State actual topology counts and version.
2. **Packet Tracer:** renew PStaff1 DHCP (after fix), verify correct VLAN/gateway/DNS; visit `www.rescuenet.com`; compare FTP permitted operations vs denied staff; inspect OSPF neighbors/routes and PAT translations. Show one native branch uplink shutdown, alternate path, restore; explain why core failure is not covered. Use captured evidence if unsupported but state limitation.
3. **Dashboard:** create fictional fire incident at hospital with six affected, active hazard and immediate danger; expected illustrative score 9 critical. Show rule breakdown and required response. Dispatch notifications, acknowledge eligible departments, allocate units, move responding, resolve, confirm resources released and analytics changed.
4. **Network explorer:** select HRouter uplink, disable modeled link and trace new path through PRouter; show source label and model cost. Demonstrate core failure no path, restore. Explain this is not a live PT change.
5. **Protocol lab:** step through DHCP DORA and OSPF cost, then NAT or ACL. Show packet animation, real snapshot labels, pause/replay and negative case. Conclude with tests, Git history, known limitations and URLs.

## Viva questions and precise answers
| Question | Answer |
|---|---|
| Why VLANs plus subnets? | VLANs partition L2 broadcast domains; IP subnets support L3 routing and policy. VLAN alone does not prevent routed communication. |
| Why router-on-a-stick? | One trunk carries tagged frames from multiple VLANs; router subinterfaces provide gateways, reducing physical interface requirements. |
| How does DHCP work? | Discover, Offer, Request, Acknowledge; clients receive IP/mask/default gateway/DNS. Local site routers are DHCP servers here. |
| DNS vs HTTP? | DNS maps name to address; HTTP exchanges application requests/responses over transport. Lab domain maps to internal .20, not public DNS. |
| OSPF vs static routes? | OSPF link-state computes paths using SPF/Dijkstra and cost; static configured manually. AD selects route source for same prefix; cost compares OSPF paths. AD150 floating static can back up OSPF AD110. |
| What is PAT? | Many inside-local address/port pairs translated to one outside-facing global IP with unique ports; ACL 1 identifies NAT candidates. |
| What does the extended ACL do? | First matching rule permits/denies by protocol, source/dest/port; applied outbound to server segment; staff FTP denied, operations allowed under saved policy. |
| Redundancy limitation? | Direct high-cost H–P and F–R links can cover some branch uplink failures; core switch/router/server path still a SPOF. |
| Why Flask and PostgreSQL? | Flask meets backend requirement; Postgres persists concurrent isolated session data and transactions prevent resource over-allocation. |
| Is the website connected live to Packet Tracer? | No. Verified saved topology and separate native tests feed a labelled educational model. IPC is an optional future experiment. |
| How are animations trustworthy? | Pure model yields trace and metrics; UI renders those values. Replay doesn't mutate DB. |
| What happens if no resources? | Explicit shortage, pending state, retry after availability; no negative inventory. |

## Submission evidence
Final README, PRD, DESIGN, architecture, network address table and native test evidence, code and version tags, OpenAPI, DB schema, test summary, preview/prod URLs, `.pkt` for instructor (sanitized and local/private), final screenshots and presentation if requested. AImemory documents remaining limitations.
