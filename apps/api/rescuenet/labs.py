"""Bounded teaching sequences. Forwarding and policy always come from trace_packet."""

from .network_model import build_logical_graph, model_provenance, trace_packet

SCENARIOS = {
    "vlan": ("cross", "same"),
    "dhcp": tuple(
        f"{site}{role}{number}"
        for site in "HPFR"
        for role in ("Staff", "Op")
        for number in (1, 2)
    ),
    "dns-http": ("web", "tcp-dns"),
    "ftp-email": ("operations", "staff", "mail", "passive"),
    "ospf": ("hospital", "fire"),
    "nat-acl": ("pat", "staff", "operations"),
}


staff, ops = "HStaff1", "HOp1"


class Lesson:
    def __init__(self, net, lesson, scenario, disabled, revision):
        self.net = net
        self.lesson = lesson
        self.scenario = scenario
        self.disabled = disabled
        self.revision = revision
        steps = []
        assumptions = [
            "Saved configuration and synthetic messages. No live packets, leases or service sessions."
        ]
        self.result = dict(
            lesson=lesson,
            scenario=scenario,
            topology_revision=revision,
            disabled_links=sorted(disabled),
            model_provenance=model_provenance(net),
            model_assumptions=assumptions,
            steps=steps,
            outcome="permitted",
            route_cost=None,
            logical_route=[],
            mappings=[],
        )

    def add(self, title, why, changed, nodes, links, decision, packet, algorithm=None):
        steps = self.result["steps"]
        steps.append(
            dict(
                id=f"{self.lesson}-{len(steps) + 1:02}",
                title=title,
                explanation=why,
                changed=changed,
                nodes=list(nodes),
                links=list(links),
                decision=decision,
                packet=packet,
                algorithm=algorithm,
            )
        )

    def path(self, src, dst, protocol, mode=None):
        return trace_packet(
            self.net,
            src,
            dst,
            protocol,
            mode=mode,
            disabled_links=self.disabled,
            topology_revision=self.revision,
        )

    def transfer(self, route, title, why, changed, packet):
        acl = route["acl"]
        nodes, links = route["physical_nodes"], route["physical_links"]
        if acl["evaluated"]:
            packet = {
                **packet,
                "ACL": f"{acl['acl_name']} · {acl['interface']} {acl['direction']} · {acl['decision']}",
                "Rule": acl["matched_rule"] or acl["reason"],
            }
        if route["outcome"] != "permitted":
            self.result["outcome"] = route["outcome"]
            reason = route["unreachable_reason"] or acl["reason"]
            if reason == "no_ospf_route":
                reason = "No OSPF path connects the routers. The remaining adjacencies cannot reach the destination."
            failure = route["steps"][-1]
            self.add(
                f"Stopped · {title}",
                reason,
                "No delivery. Later messages are skipped.",
                nodes or failure["nodes"],
                links or failure["links"],
                route["outcome"],
                packet,
            )
            return False
        self.add(title, why, changed, nodes, links, "permitted", packet)
        return True

    def vlan(self):
        net, scenario = self.net, self.scenario
        dst = ops if scenario == "cross" else "HStaff2"
        a, b = net.attachments[staff], net.attachments[dst]
        route = self.path(staff, dst, "icmp")
        if route["outcome"] != "permitted":
            self.transfer(route, "Frame forwarding", "", "", {"VLAN": str(a.vlan_id)})
        else:
            nodes, links = route["physical_nodes"], route["physical_links"]

            def hop(i, title, why, change, vlan, tag):
                self.add(
                    title,
                    why,
                    change,
                    nodes[i : i + 2],
                    [links[i]],
                    "forward",
                    {"VLAN": str(vlan), "Frame": tag, "Link": links[i]},
                )

            hop(
                0,
                "Enter the access port",
                "The switch classifies an untagged staff frame by its ingress port.",
                f"{staff} enters VLAN {a.vlan_id}.",
                a.vlan_id,
                "Untagged",
            )
            if a.vlan_id != b.vlan_id:
                hop(
                    1,
                    "Tag the trunk",
                    "The destination is outside the staff subnet. The gateway receives the frame.",
                    f"802.1Q selects G0/0.{a.vlan_id} at {a.subnet[1]}.",
                    a.vlan_id,
                    "802.1Q",
                )
                hop(
                    2,
                    "Route between subinterfaces",
                    "One physical trunk carries both VLANs. The router builds a new frame for the operations subnet.",
                    f"G0/0.{b.vlan_id} · {b.subnet[1]} sends a new tag.",
                    b.vlan_id,
                    "802.1Q",
                )
            hop(
                len(links) - 1,
                "Deliver on the access port",
                "VLANs separate broadcasts. A router can still forward unicast traffic between them."
                if scenario == "cross"
                else "Both hosts share a broadcast domain. The switch forwards locally without visiting a gateway.",
                f"{dst} receives an untagged frame.",
                b.vlan_id,
                "Untagged",
            )

    def dhcp(self):
        net, scenario = self.net, self.scenario
        client = net.attachments[scenario]
        router = client.router_id
        self.result["model_assumptions"].append(
            "Department router pools exclude .1 through .10. Broadcast flag set for replies. No persistent binding."
        )
        if not client.dhcp_enabled:
            self.result["outcome"] = "disabled"
            self.add(
                "No Discover",
                "DHCP is off in the saved workstation settings. No network message is initiated.",
                "Enable DHCP in a native lab copy to test acquisition.",
                [scenario],
                [],
                "disabled",
                {"DHCP": "Off"},
            )
        else:
            config = {
                "Pool": f"{router} · {client.subnet}",
                "Offer": str(client.subnet[11]),
                "Mask": str(client.subnet.netmask),
                "Gateway": str(client.subnet[1]),
                "DNS": str(net.attachments["DNS"].address),
            }
            for title, reply, why, change in [
                (
                    "Discover",
                    False,
                    "A client without an address broadcasts within its VLAN. The department router serves this subnet.",
                    "Discover reaches the local pool.",
                ),
                (
                    "Offer",
                    True,
                    "The first illustrative candidate follows the ten excluded addresses.",
                    "The server proposes an address.",
                ),
                (
                    "Request",
                    False,
                    "Broadcasting the selection informs any other offering servers.",
                    "The client requests the offered address.",
                ),
                (
                    "ACK",
                    True,
                    "The router confirms the parameters. A bound client could later renew by directed unicast.",
                    "The example client can use the configuration.",
                ),
            ]:
                src, dst = (router, scenario) if reply else (scenario, router)
                route = self.path(src, dst, "icmp")
                packet = {
                    "Message": title,
                    "UDP": "67 → 68" if reply else "68 → 67",
                    "Destination": "255.255.255.255 · broadcast",
                    "VLAN": str(client.vlan_id),
                }
                if title != "Discover":
                    packet.update(config)
                if not self.transfer(route, title, why, change, packet):
                    break

    def ospf(self):
        net, scenario, result = self.net, self.scenario, self.result
        dst = ops if scenario == "hospital" else "FOp1"
        route = self.path("HTTP", dst, "icmp")
        result.update(
            route_cost=route["route_cost"], logical_route=route["logical_route"]
        )
        self.result["model_assumptions"].extend(
            [
                "VLAN 100 adjacency costs 1 (illustrative). Direct backups cost 100 (saved). No LSA aging, DR election or IOS convergence.",
                "For equal prefixes OSPF distance 110 beats the saved floating static distance 150. Administrative distance ranks route sources, not path cost.",
            ]
        )
        graph = build_logical_graph(net, self.disabled)
        for d in route["dijkstra_steps"]:
            cur, other = d["current_node"], d["examined_neighbor"]
            edge = next(
                (e for e in graph.edges[cur] if e.edge_id == d["edge_id"]), None
            )
            cost = d["tentative_distances"][cur]
            if edge:
                change = (
                    f"{other} now costs {d['proposed_cost']} via {cur}."
                    if d["relaxed"]
                    else f"Keep the existing distance to {other}."
                )
                self.add(
                    f"Examine {cur} → {other}",
                    f"{cur} is settled at {cost}. Relaxation tests whether this edge improves the best known distance to {other}.",
                    change,
                    edge.physical_nodes,
                    edge.physical_links,
                    "relax" if d["relaxed"] else "keep",
                    {
                        "Candidate": f"{cost} + {edge.cost} = {d['proposed_cost']}",
                        "Cost source": edge.cost_source.replace("_", " "),
                        "Adjacency": "VLAN 100" if not edge.backup else "Direct backup",
                        "Previous": "∞"
                        if d["previous_cost"] is None
                        else str(d["previous_cost"]),
                    },
                    d,
                )
            else:
                self.add(
                    f"Settle {cur}",
                    "The smallest remaining distance is final.",
                    f"{cur} settled at cost {cost}.",
                    [cur],
                    [],
                    "settled",
                    {"Distance": str(cost)},
                    d,
                )
        breakdown = route["cost_breakdown"]
        self.transfer(
            route,
            "Forward along the selected route",
            "Follow predecessors to the source. Path cost selects an OSPF route. For the same prefix, administrative distance 110 prefers OSPF to a floating static route at 150.",
            f"{route['path_class'].title()} route · cost {route['route_cost']}",
            {
                "Observed cost": str(breakdown["observed_config_cost"]),
                "Illustrative cost": str(breakdown["illustrative_model_cost"]),
            },
        )

    def pat(self):
        net, result = self.net, self.result
        outside = next(
            i
            for i in net.nodes[net.central_router]["saved_interfaces"]
            if i.get("nat") == "outside"
        )
        public = outside["address_mask"].split()[0]
        peer = f"{net.attachments['Internet'].address}:80"
        self.result["model_assumptions"].append(
            "Synthetic TCP mappings only. ISP uses a static default. SERVER-ACCESS applies separately on G0/1 toward servers."
        )
        for idx, src in enumerate([staff, ops]):
            local = f"{net.attachments[src].subnet[11]}:49152"
            translated = f"{public}:{40001 + idx}"
            route = self.path(src, "Internet", "http")
            mapping = {
                "Inside local": local,
                "Inside global": translated,
                "TCP peer": peer,
            }
            if route["outcome"] != "permitted":
                self.transfer(
                    route,
                    "Outbound TCP",
                    "",
                    "",
                    {"Inside local": local, "TCP peer": peer},
                )
                break
            nodes, links = route["physical_nodes"], route["physical_links"]
            i = nodes.index(net.central_router)
            self.add(
                f"{src} opens a flow",
                "The packet enters CentralRouter on inside G0/0.",
                f"Source socket {local}.",
                nodes[: i + 1],
                links[:i],
                "inside",
                {"TCP": f"{local} → {peer}"},
            )
            result["mappings"].append(mapping)
            self.add(
                "Overload the outside interface",
                "PAT shares G0/2 across clients. Unique source ports distinguish their replies.",
                f"{local} becomes {translated}.",
                nodes[i:],
                links[i:],
                "translate",
                mapping,
            )
        if len(result["mappings"]) == 2:
            for src, mapping in zip([staff, ops], result["mappings"], strict=True):
                route = self.path("Internet", src, "http")
                if route["outcome"] != "permitted":
                    self.transfer(route, "Return TCP", "", "", mapping)
                    break
                nodes, links = route["physical_nodes"], route["physical_links"]
                i = nodes.index(net.central_router)
                self.add(
                    "Match the reply",
                    "The destination port selects the synthetic entry on G0/2.",
                    f"Reply targets {mapping['Inside global']}.",
                    nodes[: i + 1],
                    links[:i],
                    "lookup",
                    mapping,
                )
                self.add(
                    "Reverse the translation",
                    "CentralRouter restores the inside destination before forwarding.",
                    f"{mapping['Inside local']} receives this reply.",
                    nodes[i:],
                    links[i:],
                    "reverse",
                    mapping,
                )

    def applications(self):
        net, lesson, scenario = self.net, self.lesson, self.scenario
        src = staff if scenario == "staff" else ops
        if lesson == "dns-http":
            messages = [
                (
                    "DNS query",
                    "DNS",
                    "dns",
                    False,
                    "Ask for the A record of www.rescuenet.com.",
                    "The resolver receives the question.",
                ),
                (
                    "DNS answer",
                    "DNS",
                    "dns",
                    True,
                    "The saved A record names the HTTP server.",
                    f"www.rescuenet.com → {net.attachments['HTTP'].address}",
                ),
                (
                    "SYN",
                    "HTTP",
                    "http",
                    False,
                    "TCP needs a connection before HTTP can send a request.",
                    "The client proposes a sequence number.",
                ),
                (
                    "SYN + ACK",
                    "HTTP",
                    "http",
                    True,
                    "The server acknowledges the SYN and proposes its own sequence number.",
                    "The client learns the server sequence.",
                ),
                (
                    "ACK",
                    "HTTP",
                    "http",
                    False,
                    "The client acknowledges the server sequence.",
                    "The teaching connection is established.",
                ),
                (
                    "HTTP GET",
                    "HTTP",
                    "http",
                    False,
                    "The browser requests the root document.",
                    "GET / · Host www.rescuenet.com",
                ),
                (
                    "HTTP response",
                    "HTTP",
                    "http",
                    True,
                    "The reply travels back over the modeled return path.",
                    "Illustrative 200 OK.",
                ),
            ]
        elif scenario == "mail":
            messages = [
                (
                    "SMTP submission",
                    "EMAIL",
                    "smtp",
                    False,
                    "The saved mail service accepts modeled SMTP on TCP 25.",
                    "Example message submitted.",
                ),
                (
                    "POP3 retrieval",
                    "EMAIL",
                    "pop3",
                    False,
                    "A mailbox client opens a separate TCP connection on port 110.",
                    "Client requests mailbox contents.",
                ),
                (
                    "POP3 response",
                    "EMAIL",
                    "pop3",
                    True,
                    "Return traffic enters the server-facing interface, outside its outbound ACL.",
                    "Example message retrieved.",
                ),
            ]
        else:
            messages = [
                (
                    "Passive FTP data" if scenario == "passive" else "FTP control",
                    "FTP",
                    "ftp",
                    False,
                    "SERVER-ACCESS checks operations subnets at the server-facing egress.",
                    "Control path permitted.",
                )
            ]
            if lesson == "ftp-email" and scenario == "operations":
                messages.append(
                    (
                        "Active FTP data",
                        "FTP",
                        "ftp",
                        True,
                        "Active FTP opens a separate connection from server port 20 to a client-selected port. An outbound destination-port rule alone cannot prove that exchange.",
                        "Illustrative reverse path only. Passive negotiation is unsupported.",
                    )
                )
        self.result["model_assumptions"].append(
            "Connection and application messages are illustrative. No file, mail or HTTP transfer occurs."
        )
        for title, server, proto, reply, why, changed in messages:
            mode = {"tcp-dns": "tcp", "passive": "passive_data"}.get(scenario)
            if reply and proto == "ftp":
                mode = "active_data"
            route = (
                self.path(server, src, proto, mode)
                if reply
                else self.path(src, server, proto, mode)
            )
            addr = net.attachments[server].address
            service = f"{addr}:{route['port'] or 'negotiated'}"
            local = f"{net.attachments[src].subnet[11]}:{49153 if proto == 'http' or (proto == 'ftp' and reply) else 49152}"
            packet = {
                "Transport": route["acl"]["transport_protocol"].upper(),
                "Source": service if reply else local,
                "Destination": local if reply else service,
                "Host": src,
            }
            if not self.transfer(route, title, why, changed, packet):
                break


def lesson_trace(net, lesson, scenario, disabled, revision):
    model = Lesson(net, lesson, scenario, disabled, revision)
    if lesson == "vlan":
        model.vlan()
    elif lesson == "dhcp":
        model.dhcp()
    elif lesson == "ospf":
        model.ospf()
    elif lesson == "nat-acl" and scenario == "pat":
        model.pat()
    else:
        model.applications()
    result = model.result
    steps = result["steps"]
    result["summary"] = f"{steps[-1]['title']} · {steps[-1]['changed']}"
    return result
