# RescueNet classroom demonstration

RescueNet is an educational emergency response and computer networking simulation. It connects incident classification, modeled department notifications, routing, resource coordination, and analytics in one local exercise. Communications are calculated from the saved Cisco Packet Tracer configuration using a diagnostic ICMP reachability proxy. No real emergency alerts or native Packet Tracer packets are sent (`runtime_verified=false`).

## Before presenting

The launcher defaults to port 8080. For classroom acceptance, use **http://127.0.0.1:4180**. From the repository root, with local prerequisites installed, run:

```sh
RESCUENET_PORT=4180 "./scripts/run_local.sh" start --rebuild
```

Check **Build V2-M00.5-R1** in the top banner. Use `"./scripts/run_local.sh" stop` before changing ports. The launcher keeps its database volume and uses a separate cookie from Vite development.

1. Open **http://127.0.0.1:4180**. Point out the dismissible 3-step **Quick tour** (client-only `localStorage`) and the three guided paths (**Report an emergency**, **Explore the network**, **Learn a lab**).
2. Click **Report an emergency →**, leave the seed blank (or set a fixed seed for repeatability), and click **Start demo session**. The report dialog opens automatically.
3. Click **Escape** once to show the empty **Command center**: the **Next action** card (`READY`) and **Next: Report emergency →** sit above the fold, the **Incident queue** sits above the topology map, and VLAN/router/revision facts are collapsed by default.
4. Confirm in **Network** that all links are enabled before beginning the live demo.

## Labeled topology diagram

The full 36-device, 34-link topology is embedded in **Incident network view** and HTML exports. This simplified diagram highlights the Hospital example links:

```mermaid
flowchart LR
  HTTP[HTTP server]
  SS[Server switch · SSwitch]
  CR[Central router · CentralRouter]
  CS[Core switch · CentralSwitch]
  HR[Hospital router · HRouter]
  HS[Hospital switch · HSwitch]
  HOp1[Hospital operations PC · HOp1]
  PR[Police router · PRouter]

  HTTP ---|link-10| SS
  SS ---|link-14| CR
  CR ---|link-30 · shared VLAN 100| CS
  CS ---|link-26 · primary uplink| HR
  HR ---|link-19| HS
  HS ---|link-17| HOp1
  CS -.->|link-27| PR
  PR -.->|link-33 · backup path| HR
```

Notification direction is **HTTP → HOp1**. Acknowledgment is a separate return-path check (**HOp1 → HTTP**).

## Presentation script

### 1. Report and classify (3 clicks from Home)

From **Home**, select **Report an emergency →** → **Start demo session** → **Submit report** (Medical, Hospital, affected `2`). Point out:

- The **Next action** card displays phase badge `CLASSIFIED` and **Next: Send emergency notifications →** above the fold.
- Classification reasons appear under the incident summary; technical IDs and times stay tucked under **Incident ID and times**.
- Hover or Tab to **Key terms** chips (`ICMP proxy`, `OSPF`, `Route cost`, `VLAN`) for plain-language explanations.
- **Incident network view** shows no packet movement yet because notifications have not been sent.

### 2. Send a notification and read WHAT CHANGED

Click **Next: Send emergency notifications →**. Immediately below the card, the mint **WHAT CHANGED** strip confirms the update and attempt outcome. The **Next action** badge flips to `DISPATCHING · AWAITING REPLY`, and the single black primary button becomes **Next: Confirm receipt from Hospital →**.

Scroll to **Incident network view** to watch the recorded forward route (`HTTP → HOp1`, modeled routing cost **1**, not seconds). Open **Delivery evidence** on the Hospital card when students ask for logical path, physical links, or topology revision.

### 3. Return acknowledgment

Click **Next: Confirm receipt from Hospital →** (or **Acknowledge Hospital**). This runs a separate reverse-path check (`HOp1 → HTTP`). Playback labels the heading **Return acknowledgment** and distinguishes **Forwarding at hop** from overall message direction.

### 4. Allocate, respond, resolve, or cancel

1. Click **Next: Allocate required resources →** to reserve units.
2. Advance simulated time with **+15s**, then click **Next: Mark units responding →**.
3. Finish with **Next: Resolve emergency →** (releases units once and keeps history).
4. To stop an active incident early, click **Cancel incident**. Read the confirmation dialog contrasting **Cancel** vs **Resolve** and exact reserved-unit release count before clicking **Confirm cancellation**.

### 5. Demonstrate primary-to-backup failover (cost 101)

On a new Hospital incident before sending notifications:

1. Open **Network** and disable **link-26**.
2. Return to the incident and click **Next: Send emergency notifications →**. The route travels via `PRouter` and backup `link-33` at cost **101**.

### 6. Demonstrate complete route outage and recovery

1. Keep **link-26** disabled and disable **link-33** in **Network**.
2. On a fresh Medical incident, send notifications. Verify the **Next action** card shows `ACTION NEEDED · ROUTE DOWN` with **Next: Restore link in Network →** (no receipt button appears while delivery failed).
3. In **Incident network view**, playback stops at `HTTP` with **No path**.
4. Restore **link-26** and **link-33** in **Network**, return to the incident, verify **Next action** switches to `ACTION NEEDED · RETRY` with **Next: Retry delivery to Hospital →**, click it, and confirm the delivery succeeds.

### 7. Multi-department exercise and exports

Generate **Disaster critical** from **Seeded training scenarios** to show all four required departments highlighted on the map and use **Play all communications** for ordered replay.

- **Single incident HTML:** **Download incident report** (`rescuenet-incident-<id>.html`) in **Incident network view**.
- **Session HTML:** **Download session report** (`rescuenet-session-report.html`) on **Command center** (use individual incident reports when attributing attempts across multiple incidents of the same department; `CTO-48` is deferred to `V2-M03`).
- **Analytics CSV:** **Analytics** → **Download analytics CSV** (`rescuenet-analytics.csv`) with filtered cohort metrics, department capacities, and `runtime_verified=false`.

## Likely viva questions

- **Does RescueNet send real alerts?** No. It records modeled outcomes using the saved topology and a diagnostic ICMP reachability proxy.
- **Does the `.pkt` file prove connectivity works?** No. `runtime_verified=false` until separately verified in native Packet Tracer.
- **Why is backup cost 101?** It combines the observed backup OSPF cost (`100`) with illustrative backbone weight (`1`). It is a routing weight, not elapsed seconds.
- **Does Cancel delete history?** No. It stops the incident early without marking it resolved, releases reserved units once, and keeps the event log.
- **Does the Quick tour touch PostgreSQL?** No. Dismissal is stored solely in client `localStorage` (`rescuenet:first-run-walkthrough:v1`).
- **What clears an exercise?** **Reset session** (with confirmation dialog) clears incidents, allocations, and link overrides while preserving the seed.
