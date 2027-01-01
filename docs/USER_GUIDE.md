# Your first RescueNet exercise

RescueNet is an educational emergency response and computer networking simulation. It connects incident classification, modeled department notifications, routing, resource coordination, and analytics in one local browser session. Messages and acknowledgments use the saved Cisco Packet Tracer configuration with a diagnostic ICMP reachability proxy. No real emergency messages or native Packet Tracer packets are transmitted (`runtime_verified=false`). Use fictional details only.

## Start locally

The launcher defaults to port 8080. For classroom acceptance, use **http://127.0.0.1:4180**. From the repository root, with local prerequisites installed, run:

```sh
RESCUENET_PORT=4180 "./scripts/run_local.sh" start --rebuild
```

Check **Build V2-M00.5-R1** in the top banner. Stop an existing launcher on another port with `"./scripts/run_local.sh" stop` before starting again. The launcher preserves its database volume; development and acceptance use separate cookies in the same browser.

### Launcher recovery

Docker keeps the same local database across checkouts. Each OS user now has one credential file per container, shared by all checkouts using the same state directory. Find its path without displaying passwords.

```sh
container="${RESCUENET_DB_CONTAINER:-rescuenet-local-db}"
dir="${XDG_STATE_HOME:-$HOME/.local/state}/rescuenet-local/$container"
printf '%s\n' "$dir/db.env"
```

The launcher uses that file first. If absent, it copies the current checkout's `.rescuenet-local/db.env` and preserves the original. Only a new container with neither file gets fresh credentials. Logs and server PIDs stay in each checkout. Stopping the launcher also stops the shared database, so coordinate with anyone using it.

1. **Missing credentials for an existing container** — Check the container name and state directory. Run the updated launcher from a checkout with the working legacy file first, then retry the new checkout. If restoring a trusted backup, use directory mode `700` and file mode `600`.
2. **Credentials do not match** — A stale shared file takes precedence. Stop local clients. Preserve the stale file under a unique private backup name before restoring a known working file. Never delete the container or volume. If the container is missing but its volume survived, restore the matching file before starting.
3. **Manual password sync, local administrator only** — If no working copy remains, set `umask 077`, run `mkdir -p "$dir"` and `chmod 700 "$dir"`, then use a trusted private editor to prepare `"$dir/db.env"` with three different random passwords (48 hex characters each). Replace the placeholders below. Keep a protected backup of any previous file. Never paste passwords into commands, logs or tickets.

   ```text
   RESCUENET_DB_ADMIN_PASSWORD=<admin-password>
   RESCUENET_DB_MIGRATE_PASSWORD=<migration-password>
   RESCUENET_DB_RUNTIME_PASSWORD=<runtime-password>
   ```

   Run `chmod 600 "$dir/db.env"`. Open the existing local container's administrator console. Start the container first if stopped.

   ```sh
   docker start "$container"
   docker exec -it "$container" psql -X -U postgres -d "${RESCUENET_DB_NAME:-rescuenet_local}"
   ```

   At the psql prompt, run each command separately. Enter the corresponding value twice at the hidden prompts, in file order. This manually changes the three database passwords. If administrator access fails, ask the database owner for help. Keep authentication enabled.

   ```text
   \password postgres
   \password rescuenet_migrate
   \password rescuenet_runtime
   \q
   ```

4. Run `RESCUENET_PORT=4180 ./scripts/run_local.sh start` and then `RESCUENET_PORT=4180 ./scripts/run_local.sh status`. Expect health and readiness HTTP 200. Check that previous incidents remain available in the original browser session.

## Start from Home (3-click flow)

On **Home**, you can step through or skip the **Quick tour** (saved client-side in `localStorage`, separate from simulation state; use **Replay quick tour** to reopen it). Below the tour sit three guided paths with steps, estimated minutes, and level:

- **Report an emergency** (5 steps · 4 min · Beginner): opens Command Center and launches the report form right after your session starts.
- **Explore the network** (3 steps · 3 min · Beginner): inspect the 36-device, 34-link topology and test cable failures.
- **Learn a lab** (6 labs · 10 min · Guided): step through VLAN switching, DHCP DORA, DNS/HTTP, FTP/email, OSPF, and NAT/PAT.

For a fresh 3-click report: select **Report an emergency →**, click **Start demo session**, then click **Submit report**.

## Run a medical exercise

1. **Follow the Next action card.** Every screen puts a yellow **Next action** card with a phase badge (such as `READY`, `CLASSIFIED`, `DISPATCHING · AWAITING REPLY`, `RESPONDING`, or `RESOLVED`) and **one** black primary button above the fold at `1366×768`.
2. **Report or pick a scenario.** From **Command center**, use **Next: Report emergency →** (or pick a white **Seeded training scenarios** button such as **Generate Disaster critical**). Submit with fictional details.
3. **Send notifications.** On Incident detail, click **Next: Send emergency notifications →**. A mint **WHAT CHANGED** strip confirms the update immediately below the card.
4. **Confirm receipt.** Click **Next: Confirm receipt from Hospital →** (or **Acknowledge Hospital** on its card). In a multi-team incident, confirm each remaining department reply.
5. **Allocate resources.** Click **Next: Allocate required resources →** to reserve idle units. If a pool is short, the badge switches to `ACTION NEEDED · SHORTAGE` and directs you to **Next: Check other incidents →**.
6. **Respond and resolve.** Click **+15s** if you want to model a delay, then click **Next: Mark units responding →**, and finish with **Next: Resolve emergency →**. The card shows **Incident closed** with released units. Reload to confirm persistence.

## Cancel vs Resolve

- **Resolve emergency** marks a completed response after units are dispatched and responding, releasing reserved units once.
- **Cancel incident** (red-outlined secondary button on active incidents) opens a confirmation dialog explaining the difference and how many reserved units will be released before taking effect. Press **Escape** or **Keep incident** to abort, or **Confirm cancellation** to stop early. Event history stays recorded.
- **Reset session** clears all incidents, allocations, and link overrides in your session, returning simulated time to `0s`.

## Understand terms and hidden details

- **Key terms chips** (`ICMP proxy`, `OSPF`, `DORA`, `NAT/PAT`, `Route cost`, `VLAN`) open plain-language definitions on hover, keyboard focus, or tap; press **Escape** to close.
- Technical details (**Session & topology facts**, **Session topology facts**, **Network & VLAN facts**, **Delivery evidence**, **Return evidence**, **Network model & revision facts**, and **Incident ID and times**) stay collapsed by default. Expand them whenever you need revisions, router IDs, VLAN tags, route costs, or UTC timestamps.
- The simulated clock advances only with `+5s`, `+15s`, `+30s`, and `+60s`.

## Watch a packet and try a failure

Open **Network**. Keep `HTTP` as source, `HOp1` as destination, and `ICMP` as test protocol. Click **Trace modeled route**, then **Play**. Use **Show entire network**, **Focus view**, **Pause**, speed controls, **Previous**/**Next**, or **Replay**. Under reduced motion, animations remain completely static while arrows, highlights, and step text remain readable.

- Normal `HTTP` to `HOp1` modeled cost is **1** (a routing weight, not seconds).
- Disable **link-26** and click **Recalculate** to see backup routing over **link-33** at cost **101**.
- Disable **link-33** too to trigger **Unreachable**. On a failed incident, the **Next action** card shows `ACTION NEEDED · ROUTE DOWN` with **Next: Restore link in Network →** (never prompting receipt before delivery succeeds).
- Restore the link in **Network** and return to click **Next: Retry delivery to Hospital →**.

## Try the six protocol labs

Choose **Protocol labs**, open a lesson, and select a **Scenario**. Use **Next** or **Play**, and open **Packet & frame** or **Routing decision** for details:

| Lesson | What to compare |
| --- | --- |
| VLAN switching | Same-VLAN forwarding vs routed inter-VLAN trunk (`link-19`). |
| DHCP DORA | `HStaff1` four-step lease vs a PC with DHCP off. |
| DNS & HTTP | UDP port 53 name lookup, TCP setup, HTTP GET, and TCP DNS. |
| FTP & email | Operations vs staff FTP ACL rules, SMTP/POP3 mail, passive FTP limit. |
| OSPF & failover | Primary cost 1 vs backup cost 101 vs unreachable after link failures. |
| NAT, PAT & ACL | Shared `203.0.113.1` port overload and `SERVER-ACCESS` ACL decisions. |

## Exports and reports

- **Analytics CSV:** Open **Analytics**, check optional UTC/type/status filters, and click **Download analytics CSV** (`rescuenet-analytics.csv`). Includes filtered totals, current department capacity, and `runtime_verified=false`.
- **Single incident HTML:** On an incident's **Incident network view**, click **Download incident report** (`rescuenet-incident-<id>.html`) for the full topology SVG, communication history, and allocations.
- **Session HTML:** On **Command center**, click **Download session report** (`rescuenet-session-report.html`). Note: session communication rows currently omit per-row incident IDs (`CTO-48`, planned for `V2-M03`), so use individual incident reports when attributing attempts across multiple incidents of the same department.

For a classroom presentation script and viva questions, see the [demonstration guide](DEMONSTRATION_GUIDE.md).
