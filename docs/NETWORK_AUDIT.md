# Packet Tracer audit | actual cnproject.pkt

**Observed offline, 2026-12-15.** Source SHA-256 `2bf38805c02801c3adcd8134d305d4dd4531776e737d99e37d3c0a85f6affd1d`. File 170,398 bytes; Packet Tracer saved version `9.0.1.0858`. Used locally available libgcrypt Twofish-EAX with successful authentication tag, then decompressed and parsed saved XML; no external scripts executed, no source changes, no raw XML/credentials included in outputs. Format reference: [cisco-pka-to-xml](https://github.com/jeamxn/cisco-pka-to-xml). Native Packet Tracer is not available in this environment. Static flags and config are not runtime proof.

## Inventory and addressing (observed)
36 total devices: 16 PC-PT workstations, 6 Cisco 2960-24TT switches, 6 Cisco 2911 routers, 5 Server-PT servers, 3 disconnected power-distribution devices. All 34 copper links saved functional=true; actual link operational state remains untested. 33 devices participate in packet graph. Exact names, models, positions, links, interfaces, DNS record and selected saved state in [topology.snapshot.json](../network/topology.snapshot.json). Power devices intentionally omitted from routing calculations.

| Site | Access switch / router | Staff VLAN / subnet | Operations VLAN / subnet |
|---|---|---|---|
| Hospital | HSwitch / HRouter | 10 / 192.168.10.0/24 | 11 / 192.168.11.0/24 |
| Police | PSwitch / PRouter | 20 / 192.168.20.0/24 | 21 / 192.168.21.0/24 |
| Fire | FSwitch / FRouter | 30 / 192.168.30.0/24 | 31 / 192.168.31.0/24 |
| Rescue | RSwitch / RRouter | 40 / 192.168.40.0/24 | 41 / 192.168.41.0/24 |

All eight departmental /24 gateway IPs end in `.1` on router G0/0 subinterfaces. Access switch F0/1–2 staff, F0/3–4 operations, F0/5 trunk allows relevant VLAN pair. DHCP configured on departmental routers: excludes .1–.10, DNS 192.168.50.10, gateway .1. No need to create extra DHCP servers unless rubric requires centralized DHCP (proposal only requires DHCP).

| Infrastructure | Observed addresses |
|---|---|
| Backbone VLAN 100 | CentralSwitch F0/1–5 access VLAN 100; 192.168.100.0/24 |
| CentralRouter G0/0 | 192.168.100.1/24 |
| HRouter / PRouter / FRouter / RRouter G0/1 | 192.168.100.2 / .3 / .4 / .5 |
| Hospital–Police direct G0/2 | 10.0.0.1/30 – 10.0.0.2/30; OSPF cost 100 on both |
| Fire–Rescue direct G0/2 | 10.0.0.5/30 – 10.0.0.6/30; OSPF cost 100 on both |
| CentralRouter G0/1 / SSwitch | 192.168.50.1/24 |
| DNS / HTTP / FTP / EMAIL | 192.168.50.10 / .20 / .30 / .40 |
| CentralRouter G0/2 – ISP G0/0 | 203.0.113.1/30 – 203.0.113.2/30 |
| ISP G0/1 – Internet server | 8.8.8.1/24 – 8.8.8.8/24 (simulated only; public address used inside lab, do not contact real 8.8.8.8) |

## Saved protocol configuration
- Router-on-a-stick, 8 departmental DHCP pools; 13/16 PC port flags DHCP true; PStaff1, HOp2, POp2 false, no address/gateway saved. All 16 PC port IP fields empty in serialized snapshot; runtime leases may be assigned after open, so do not infer all 16 failed.
- DNS enabled on DNS server; A record `www.rescuenet.com -> 192.168.50.20`. EMAIL SMTP and POP3 enabled, domain `rescuenet.com`; HTTP/FTP flags enabled on multiple servers, including servers not dedicated to those protocols. Verify desired roles and disable unnecessary services. Do not expose saved usernames/passwords. Simulated domain is not a public domain claim.
- OSPF process 1 area 0 on CentralRouter + four site routers; router IDs 1.1.1.1 to 5.5.5.5; passive default and explicit active transit links. Central originates default. ISP no OSPF. Site default static to 192.168.100.1, central default to 203.0.113.2. Central floating static routes AD 150 for departmental networks; Hospital .10/.11 each have two configured next hops (.2 and .3). Inspect and correct policy if unintended. OSPF AD 110 preferred for same prefix under normal conditions.
- CentralRouter NAT inside G0/0 and G0/1, outside G0/2; `ip nat inside source list 1 interface GigabitEthernet0/2 overload`; ACL 1 permits 192.168.0.0/16. ISP server reachability and translations not proven.
- `SERVER-ACCESS` extended ACL outbound G0/1 permits UDP DNS to .10, TCP HTTP to .20, SMTP/POP3 to .40, TCP FTP ports 20–21 to .30 only from operations subnets .11/.21/.31/.41, UDP bootps, ICMP; denies other IP. It is not full interdepartment segmentation. TCP DNS, FTP negotiated data connections, exact ICMP intent and ACL return path need testing. No evidence that all staff/operations traffic is segregated beyond VLAN L2 separation and server ACL.

## Review findings and remediation queue
| ID | Severity | Finding | Required action/evidence |
|---|---|---|---|
| PT-01 | High | Three PCs DHCP disabled with no address | Open copy; switch to DHCP; renew, verify IP/mask/gateway/DNS, ping gateway and service. |
| PT-02 | High | All leases absent from saved IP fields; cannot prove availability | Collect Desktop/IP Configuration and `show ip dhcp binding`, test every VLAN. |
| PT-03 | High | CentralSwitch/CentralRouter/SSwitch are single points of failure | Demonstrate single branch uplink failure then core outage. Don't advertise full HA. Add core redundancy only if instructor requires and approved. |
| PT-04 | High | ACL only on server-facing egress; broad ICMP/DNS and service policy incomplete | Decide explicit policy, validate staff FTP denied and operations FTP allowed, adjust rule scope only as necessary; test cross-VLAN authorized/blocked flows. |
| PT-05 | Medium | Hospital floating routes via .2 and .3 with same AD | Check `show ip route`, backup path reachability, remove unintended ECMP/blackhole risk or document intended design with proof; verify static vs OSPF interaction. |
| PT-06 | Medium | Several servers have HTTP and FTP enabled beyond assigned role | Test and disable unused services; confirm intended server roles. |
| PT-07 | Medium | FTP data channel and DNS TCP fallback not covered generally by current ACL | Validate supported PT mode, document limitations, refine ports if required. |
| PT-08 | Medium | ISP lab uses real public IP 8.8.8.8 as simulated address | Label fake endpoint; optionally migrate lab-only ISP LAN to documentation block 198.51.100.0/24 with approved coordinated update; never probe actual IP. |
| PT-09 | Medium | Raw .pkt contains saved user/config metadata | Keep raw local/private; review and sanitize credentials before sharing. No raw XML or logs committed. |

No runtime tests have been performed. All issues are open until recorded with specific test evidence. Existing topology already covers the majority of proposed network architecture; do not rebuild from scratch. Snapshot update requires new SHA, version, diff and regression tests.
