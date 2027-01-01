# Your first RescueNet exercise

RescueNet is an educational emergency response and computer networking simulation. When you report an incident, the backend classifies it and selects departments. RescueNet models notifications and separate acknowledgments through the saved Cisco Packet Tracer configuration using a diagnostic ICMP reachability proxy. Network failures can send the modeled route over a backup path or prevent delivery. Confirmed department acknowledgments gate resource allocation; resolving an incident releases units and records results for analytics. No real emergency messages or native Packet Tracer packets are transmitted. Use fictional details.

## Start locally

The launcher defaults to port 8080. For classroom acceptance, use **http://127.0.0.1:4180**. From the repository root, with the local prerequisites installed, run

```sh
RESCUENET_PORT=4180 "./scripts/run_local.sh" start --rebuild
```

Check **Build V2-M00.5-R1** in the top banner. If the launcher is already running on another port, stop it with `"./scripts/run_local.sh" stop` before starting it again. The launcher keeps its database. Start a new demo once after upgrading from the older shared cookie. Development and the launcher now remember separate sessions in the same browser.

## Run a medical exercise

1. Choose **Open command center** and **Start demo session**. Leave the seed blank. A seed is a number you can use to repeat a scenario sequence.
2. Choose **Report emergency**. Select Medical and Hospital, enter one person and choose **Submit report**. The model classifies the report and lists the reasons for its score. For a four-team exercise, generate **Disaster critical** and open the generated incident.
3. Follow **Next action**. Choose **Send emergency notifications**. A delivered message reached a department. The reply still has to get back.
4. Choose **Confirm receipt from Hospital** or **Acknowledge Hospital** on its card. They do the same thing. If the panel lists Fire, Police or Rescue, confirm each remaining reply. The waiting list shrinks after every confirmation.
5. Choose **Allocate required resources**. This reserves units. If capacity is short, check the command center for other incidents holding units. Finish an appropriate response, then allocate again. In a multi-team incident you can reserve confirmed teams early.
6. Press **+15s** if you want to model a delay. Choose **Mark units responding**, then **Resolve emergency** when the exercise is over. **Incident closed** lists the units returned to their departments. Reload to check that the result persists.

To finish a response, choose **Mark units responding**, then **Resolve emergency**. To stop an active exercise early, open the incident and choose **Cancel incident** under **Next action**. Cancellation takes effect immediately. Either action releases all reserved units once and keeps the incident and its history. Check **Incident closed**, then reload to verify the release. **Reset session** clears the whole exercise.

The clock advances only when you use the + buttons. Event details also show the real recording time in UTC. Playback speed changes neither clock nor incident state. If a command is confirmed but the page is stale, retry the refresh. If the result is uncertain, retry the same request to reuse its receipt.

## Watch a packet and try a failure

Open **Network**. Keep HTTP as the source, HOp1 as the destination and ICMP as the test protocol. HTTP here names a server. HOp1 is a Hospital operations PC. Choose **Trace modeled route**, then **Play**. The envelope follows the route. Purple identifies the current cables and yellow shows progress. Try **Show entire network** or **Focus view**. Pause, change speed, step in either direction or replay. With reduced motion, follow the arrows, highlighted devices and step text.

Use **Focus map** to enlarge the overview. Choose a department or device for a closer look. Use **+** and the pan controls to move around, **Fit diagram** to fit the current selection and **Reset view** to see every department. Escape leaves focus mode. Solid lines are primary cables, dashed lines are backups and × marks a disabled link. Power units have no data links.

- The usual HTTP to Hospital route costs **1**. Cost is a routing weight. It does not measure seconds.
- Disable the Hospital uplink **link-26** in the link controls. Choose **Recalculate**. The route through Police now costs **101**. Open route details to see the saved and example costs.
- Disable **link-33** as well and recalculate. The route is unreachable. Restore both links when finished. Changes affect your session, including incident delivery.
- If delivery failed, restore a working route and retry that department’s delivery. If the message already arrived, try the acknowledgment again after repair. The historical forward and reply records can have different topology revisions. A revision identifies the link settings used at that time. A blocked access rule is a separate decision from a missing route.

## Try the six protocol labs

Choose **Protocol labs**, open a lesson and pick a **Scenario**. Use **Next** to read one decision at a time or **Play** to advance. Open **Packet & frame** or **Routing decision** for the numbers behind the explanation.

| Lesson | Experiment | What to look for |
| --- | --- | --- |
| VLAN switching | Compare staff to staff with staff to operations. | A switch can deliver within a VLAN. A router connects different VLANs. |
| DHCP DORA | Choose HStaff1, then a PC with DHCP off. | Discover asks for help, Offer proposes an address, Request accepts it and Acknowledge confirms the example lease. |
| DNS & HTTP | Load the example site, then try TCP DNS. | DNS translates the name to an address. A TCP connection precedes the HTTP request. |
| FTP & email | Compare staff and operations FTP, then select SMTP & POP3. | Check access to file transfers. SMTP sends mail and POP3 retrieves it. Passive FTP is outside this model. |
| OSPF & failover | Compare Hospital before and after disabling its uplink. Recalculate and restore the link. | Yellow marks a route being evaluated. Dijkstra updates tentative costs and settles the cheapest known router. Packet forwarding follows the search. |
| NAT, PAT & ACL | Share one address, then compare the staff and operations access rules. | Match each original address and port to the translated pair. Watch how return traffic finds the right client and which rule allows or blocks a flow. |

## Read results and start again

**Analytics** counts incidents and successful deliveries. Each retry is another attempt. Average response time uses simulated seconds from report to responding and excludes incidents that have yet to respond. Filters narrow the results. Current reachability can differ from past delivery records.

For a spreadsheet, open **Analytics**, check the filters and choose **Download analytics CSV**. The CSV includes filtered totals and current department capacity. For a single incident, use **Download incident report** in its network view. For all incidents, return to **Command center** and choose **Download session report**. Both reports open as HTML. Use the individual report when you need to attribute a communication to one incident.

**Reset session** asks for confirmation. It clears your incidents, allocations and history, restores links and resets the clock. It retains the seed. If the session expires, start a new demo. A separate browser profile gets its own exercise.

The saved Packet Tracer file supplies devices, cables and configuration evidence. RescueNet calculates routes, access decisions, protocol messages and resource changes. These examples do not prove that native Cisco devices exchanged packets. Native runtime verification remains pending (`runtime_verified=false`).

## See the incident on the network

After you report an emergency, open its incident details or return to the command center. The **Incident network view** connects the location, severity, current status and departments selected by classification to the complete saved topology. Red marks the incident location; the yellow ring marks a required department. Department reachability, notification status and reserved units are separate pieces of information.

Before notifications are sent, playback says no communication has been recorded. After a confirmed send, the saved forward route can play automatically. Pause, step, change speed, replay, or choose a communication from the recorded history. Acknowledgment is a second communication on a separately checked return path. The **Return acknowledgment** heading identifies the reply. **Forwarding at hop** describes what the current device does in either direction. If you see **No path**, restore the link in **Network** and retry delivery before confirming receipt. Selecting **Play all communications** replays recorded routes in order. Completed incidents can be selected for replay without issuing their commands again.

Route cost compares modeled paths; it is not elapsed time. Simulation time advances only with the clock buttons. A route record includes its topology revision and UTC record time, so a later cable change does not rewrite the past. If the old disabled-link list is missing, the detail view marks that as unavailable.

Use **Presentation mode** for a fitted view. The HTML reports record topology, routes, outcomes and resources. The report states that communications are modeled from the saved configuration with a diagnostic ICMP reachability proxy. It does not represent real alerts or native Packet Tracer traffic. For a classroom walkthrough and viva prompts, see the [demonstration guide](DEMONSTRATION_GUIDE.md).
