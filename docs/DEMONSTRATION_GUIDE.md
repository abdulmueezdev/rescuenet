# RescueNet classroom demonstration

RescueNet is an educational emergency response and computer networking simulation. It connects incident classification, modeled department notifications, network routing, resource coordination and analytics in one local exercise. Messages and replies are calculated from the saved network configuration with a diagnostic ICMP reachability proxy. RescueNet does not send real emergency alerts or native Packet Tracer packets; `runtime_verified=false` remains the correct status.

## Before presenting

The launcher defaults to port 8080. For classroom acceptance, use **http://127.0.0.1:4180**. From the repository root, with the local prerequisites installed, run

```sh
RESCUENET_PORT=4180 "./scripts/run_local.sh" start --rebuild
```

Check **Build V2-M00.5-R1** in the top banner. If the launcher is already running on another port, stop it with `"./scripts/run_local.sh" stop` before starting it again. The launcher keeps its database. Start a new demo once after upgrading from the older shared cookie. Development and the launcher now remember separate sessions in the same browser.

1. Open the acceptance build and choose **Command center**.
2. Start a new demo session. Use a fictional description and leave the seed blank unless you want to repeat a known scenario.
3. Open the **Network** page once to point out its session link controls. Link changes apply to every incident in the session, so restore all links before starting a fresh example.
4. Return to the command center. The empty network view prompts you to report an emergency. After submission the map shows 36 devices, 34 physical links and the marked departments.

## Labeled topology diagrams

The complete 36-device/34-link map is embedded in the incident view and exports. This simplified diagram calls out the verified links involved in the Hospital example; it is not a replacement topology or an additional simulation.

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

The direction of a notification is **HTTP → HOp1**. Its acknowledgment is a separate recorded communication in the reverse direction, **HOp1 → HTTP**. The drawn links show the physical cables; the router sequence is the logical Layer 3 route. The full view marks disabled cables and the selected route. A link lit during playback is evidence from that recorded communication.

## Presentation script

### 1. Report and classify an incident

Report a fictional **Medical** incident at **Hospital**, with an affected count of `2`. Submit it and open its detail page. Point out:

- The incident marker is placed at Hospital and labels its current severity and status.
- The backend classified the report and selected Hospital as the required department.
- The **Next action** area says to send emergency notifications.
- Communication playback says no modeled communication is recorded yet. Reporting and classification do not create packet movement.

Ask the audience why Hospital is required. Read the classification reasons on the incident card; the department list and map highlight come from the confirmed incident response.

### 2. Send a notification and inspect its path

Choose **Send emergency notifications**. On the normal network, the model records a delivered notification to the Hospital operations endpoint. Playback starts from that confirmed event. Use **Pause**, **Previous**, **Next**, speed and **Replay** to show the endpoint, current device role, each physical cable, and the synchronized explanation. The normal modeled routing cost is **1**. It is a routing weight, not seconds.

Expand the technical evidence when asked. The recorded entry includes endpoints, logical route, physical links, primary/backup classification, outcome, topology revision, simulation time and UTC recorded time. The historic event—not the latest live trace—drives playback.

### 3. Return an acknowledgment

Choose **Acknowledge Hospital**. This records a separate return-path check. The playback label changes to **Return acknowledgment**, direction changes to HOp1 → HTTP, and the event timeline records the acknowledgment. **Forwarding at hop** describes what one device does while the overall message travels back to HTTP. Do not describe notification delivery as proof that the reply path also worked; the two directions are checked independently.

### 4. Coordinate resources and complete the incident

Choose **Allocate required resources** after the department acknowledgment. The confirmed allocation appears by the Hospital marker and in the resource table. To finish a response, choose **Mark units responding**, then **Resolve emergency**. To stop an active exercise early, open the incident and choose **Cancel incident** under **Next action**. Cancellation takes effect immediately. Either action releases all reserved units once and keeps the incident and its history. Check **Incident closed**, then reload to verify the release. **Reset session** clears the whole exercise.

### 5. Demonstrate the primary-to-backup route

Use a new Hospital incident, before dispatching it:

1. In **Network**, disable `link-26` (Hospital to CentralSwitch). Read the warning that a link change affects the whole session.
2. Return to the incident and send its notification. The recorded route should travel from the core through Police over `link-27` and backup `link-33` before reaching HRouter. The modeled routing cost is **101**.
3. Open the recorded route details and explain that the animation uses the returned backend trace and topology revision. It does not invent a route.

### 6. Demonstrate a complete Hospital route failure and recovery

Use another pending Hospital notification so there is a valid delivery operation to test:

1. Keep `link-26` disabled and disable `link-33` as well.
2. Send or retry the notification. Check **No path**. Playback stops at the last recorded hop and does not show a successful arrival.
3. Restore the necessary link or links in **Network**. Retry the failed delivery from its incident workflow.
4. Confirm the successful recorded result, then acknowledge if needed. Past failed or delivered events remain historical evidence with their own topology revisions.

Do not reset links automatically. A disabled link changes routing for all incidents in that session. Acknowledgment may also fail if its return path is unavailable; restoring a path and retrying the acknowledgment is the valid recovery.

### 7. Show multiple departments and replay

Generate **Disaster critical** from the command center. The backend classification selects Fire, Hospital, Police and Rescue. The overview shows the incidents in this session; selecting one focuses its status and history. Required departments are highlighted separately, while notification, acknowledgment, reachability and reserved-resource status remain distinct. Dispatch, acknowledge and allocate through the existing workflow. Use **Play all communications** to replay recorded routes in event order, or select a department communication and play it individually. Completed incidents remain selectable for read-only replay.

### 8. Use presentation and reports

Choose **Presentation mode** for the fitted topology and communication controls. The mode uses the selected incident and saved communication history and does not issue commands or silently alter link state. Escape exits and returns focus to the control. Use **Download incident report** or **Download session report** to produce an HTML copy with the selected saved topology illustration, incident locations, required departments, communication routes, outcomes, topology revisions, routing costs and resource allocations/releases. Exported text marks costs as model weights and records the software-simulation boundary.

For a spreadsheet, open **Analytics**, check the filters and choose **Download analytics CSV**. The CSV includes filtered totals and current department capacity. For a single incident, use **Download incident report** in its network view. For all incidents, return to **Command center** and choose **Download session report**. Both reports open as HTML. Use the individual report when you need to attribute a communication to one incident.

## Networking concepts to explain

| Concept | Beginner explanation | RescueNet example |
| --- | --- | --- |
| Physical topology | The devices and cables that are saved in the network design. | The map has 36 devices and 34 links; `link-26` joins HRouter to CentralSwitch. |
| Logical topology | The network-layer path routers select between IP networks. | CentralRouter reaches HRouter directly in the primary model, or via PRouter on backup. |
| Switch | Forwards frames within a local network or VLAN. | HSwitch connects HOp1 to HRouter. |
| Router | Chooses a route between different IP networks. | CentralRouter and the department routers form the modeled routed path. |
| VLAN and inter-VLAN routing | A VLAN separates Layer 2 broadcast groups; routing moves traffic between IP subnets. | The VLAN lab compares same-VLAN forwarding with the router path between VLANs. A VLAN is not by itself a firewall. |
| Primary and backup routes | A backup is an alternate path used when a preferred link is unavailable. | Hospital uses the normal route at modeled cost 1, then the route via Police and `link-33` at cost 101 after `link-26` fails. |
| OSPF and Dijkstra | OSPF distributes routing information; Dijkstra's algorithm is the shortest-path calculation used in this simplified model. | The OSPF lab shows tentative distances, settled routers, edge relaxation and the chosen path. The diagram's packet playback is forwarding; it is not the Dijkstra search. |
| Routing cost and elapsed time | Cost is a weight for comparing paths, not a clock. | Cost 101 does not mean 101 seconds. Simulation seconds advance only through the clock controls. UTC shows when an event was recorded. |
| Notification and acknowledgment | Delivery checks the forward path; a department's acknowledgment checks its own return path. | A successful HTTP → HOp1 notification can be followed by a failed HOp1 → HTTP acknowledgment if links change. |
| Reachability and resources | Network reachability and available units are separate conditions. | A reachable department may have a shortage; sufficient units do not make an unreachable route deliver a notification. |

## Likely viva questions

**Does RescueNet send actual emergency notifications?** No. It records software-modeled outcomes from the saved topology and a diagnostic ICMP reachability proxy.

**Does the `.pkt` file prove that the links work?** No. It supplies configuration and topology evidence. Native Packet Tracer runtime verification remains `false` until separately performed.

**Why can the acknowledgment fail after delivery succeeded?** The return direction is checked independently, and the modeled network may have changed between the forward and return operations.

**Why is the backup cost 101?** The model combines a configured backup-path cost with its illustrative backbone weights. It is a route score, not a time measurement.

**What does a disabled cable mean for earlier messages?** It is current session state. A past message keeps its original route, outcome, event time and topology revision; playback never substitutes the current route for historic evidence.

**What happens if both Hospital paths fail?** A new delivery operation is recorded as unreachable. Its animation stops at the last recorded point and cannot show arrival.

**Can a packet animation allocate resources or advance the clock?** No. Playback is presentation-only. Confirmed incident operations and the explicit clock controls change authoritative session state.

**What do the six protocol labs show?** Modeled examples for VLAN routing, DHCP DORA, DNS/HTTP, FTP/email, OSPF/Dijkstra and NAT/PAT with ACL decisions. They explain application outputs and do not claim native Cisco runtime behavior.

## Resetting the classroom exercise

Use **Reset session** only when the current examples and their evidence are no longer needed. Confirming reset clears that session's incidents, link overrides, allocations and event history. A new browser session is isolated from other sessions. The locally served acceptance build keeps its database while the service is stopped; the documented stop command does not remove the database volume.
