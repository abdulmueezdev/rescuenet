import heapq
import ipaddress
import re
from dataclasses import dataclass

POWER_TYPE = "Power Distribution Device"
SUPPORTED_PROTOCOLS = ("dns", "http", "ftp", "smtp", "pop3", "icmp", "other_ip")
PROTOCOL_MODES = {
    "dns": ("udp", "tcp"),
    "http": ("tcp",),
    "ftp": ("control", "active_data", "passive_data"),
    "smtp": ("tcp",),
    "pop3": ("tcp",),
    "icmp": ("echo",),
    "other_ip": ("tcp", "udp"),
}
DEFAULT_PORTS = {
    "dns": 53,
    "http": 80,
    "ftp": 21,
    "smtp": 25,
    "pop3": 110,
    "icmp": None,
    "other_ip": 443,
}
DEPARTMENT_ROUTERS = {
    "hospital": ("HRouter", "HOp1"),
    "police": ("PRouter", "POp1"),
    "fire": ("FRouter", "FOp1"),
    "rescue": ("RRouter", "ROp1"),
}
REPRESENTATIVE_ORIGIN = "HTTP"
PORT_NUM_RE = re.compile(r"(\d+)$")


@dataclass(frozen=True)
class LinkInfo:
    id: str
    source: str
    target: str
    source_port: str
    target_port: str
    backup: bool
    cost: int | None
    cost_source: str

    def other(self, node_id: str) -> str:
        if node_id == self.source:
            return self.target
        if node_id == self.target:
            return self.source
        raise ValueError(f"{node_id} is not on {self.id}")


@dataclass(frozen=True)
class EndpointAttachment:
    node_id: str
    kind: str
    switch_id: str | None
    router_id: str | None
    access_link: str | None
    trunk_link: str | None
    vlan_id: int | None
    subnet: ipaddress.IPv4Network | None
    address: ipaddress.IPv4Address | None
    dhcp_enabled: bool | None
    is_operations: bool


@dataclass(frozen=True)
class PhysicalGraph:
    snapshot_source: dict
    nodes: dict[str, dict]
    packet_nodes: frozenset[str]
    power_nodes: frozenset[str]
    links: dict[str, LinkInfo]
    adjacency: dict[str, tuple[tuple[str, str], ...]]
    ospf_routers: frozenset[str]
    isp_router: str
    central_router: str
    central_switch: str
    server_switch: str
    backbone_uplinks: dict[str, str]
    site_switches: dict[str, str]
    router_trunks: dict[str, str]
    attachments: dict[str, EndpointAttachment]
    operations_subnets: frozenset[ipaddress.IPv4Network]
    isp_link: str
    internet_link: str
    server_switch_link: str


@dataclass(frozen=True)
class LogicalEdge:
    source: str
    target: str
    cost: int
    cost_source: str
    kind: str
    backup: bool
    edge_id: str
    physical_nodes: tuple[str, ...]
    physical_links: tuple[str, ...]


@dataclass(frozen=True)
class LogicalGraph:
    routers: tuple[str, ...]
    edges: dict[str, tuple[LogicalEdge, ...]]


@dataclass(frozen=True)
class DijkstraResult:
    reachable: bool
    logical_path: tuple[str, ...]
    edges: tuple[LogicalEdge, ...]
    total_cost: int | None
    uses_backup: bool
    observed_config_cost: int
    illustrative_model_cost: int
    steps: tuple[dict, ...]


def _parse_ospf_cost(nodes: dict[str, dict], link: dict) -> int | None:
    costs = []
    for side, port_key in (("source", "source_port"), ("target", "target_port")):
        node = nodes[link[side]]
        for iface in node.get("saved_interfaces", []):
            if iface.get("name") == link[port_key] and "ospf_cost" in iface:
                costs.append(int(iface["ospf_cost"]))
    return max(costs) if costs else None


def _router_subinterfaces(
    node: dict,
) -> tuple[dict[int, ipaddress.IPv4Network], ipaddress.IPv4Network | None]:
    vlans = {}
    server_net = None
    for iface in node.get("saved_interfaces", []):
        addr = iface.get("address_mask")
        if not addr:
            continue
        ip_str, mask_str = addr.split()
        net = ipaddress.IPv4Network(f"{ip_str}/{mask_str}", strict=False)
        if "dot1q" in iface:
            vlans[int(iface["dot1q"])] = net
        if iface.get("acl") == "SERVER-ACCESS out":
            server_net = net
    return vlans, server_net


def build_physical_graph(snapshot: dict) -> PhysicalGraph:
    nodes = {n["id"]: n for n in snapshot["nodes"]}
    power_nodes = frozenset(nid for nid, n in nodes.items() if n["type"] == POWER_TYPE)
    packet_nodes = frozenset(nid for nid in nodes if nid not in power_nodes)
    ospf_routers = frozenset(
        nid
        for nid, n in nodes.items()
        if n["type"] == "Router" and n.get("ospf_enabled")
    )
    isp_router = next(
        nid
        for nid, n in nodes.items()
        if n["type"] == "Router" and not n.get("ospf_enabled")
    )
    central_router = next(
        nid
        for nid in ospf_routers
        if any(
            iface.get("acl") == "SERVER-ACCESS out"
            for iface in nodes[nid].get("saved_interfaces", [])
        )
    )

    links: dict[str, LinkInfo] = {}
    adj: dict[str, list[tuple[str, str]]] = {nid: [] for nid in packet_nodes}
    for raw in snapshot["links"]:
        observed_cost = _parse_ospf_cost(nodes, raw) if raw["backup"] else None
        info = LinkInfo(
            id=raw["id"],
            source=raw["source"],
            target=raw["target"],
            source_port=raw["source_port"],
            target_port=raw["target_port"],
            backup=raw["backup"],
            cost=observed_cost,
            cost_source="observed_config"
            if observed_cost is not None
            else "illustrative_model",
        )
        links[info.id] = info
        adj[info.source].append((info.target, info.id))
        adj[info.target].append((info.source, info.id))

    adjacency = {nid: tuple(sorted(edges)) for nid, edges in adj.items()}

    central_switch = next(
        nid
        for nid, n in nodes.items()
        if n["type"] == "Switch"
        and ospf_routers.issubset({nbr for nbr, _ in adjacency[nid]})
    )
    backbone_uplinks = {
        nbr: lid for nbr, lid in adjacency[central_switch] if nbr in ospf_routers
    }
    server_switch_link = next(
        lid
        for nbr, lid in adjacency[central_router]
        if nodes[nbr]["type"] == "Switch" and nbr != central_switch
    )
    server_switch = links[server_switch_link].other(central_router)
    isp_link = next(lid for nbr, lid in adjacency[central_router] if nbr == isp_router)
    internet_link = next(
        lid for nbr, lid in adjacency[isp_router] if nodes[nbr]["type"] == "Server"
    )

    site_switches: dict[str, str] = {}
    router_trunks: dict[str, str] = {}
    router_vlans: dict[str, dict[int, ipaddress.IPv4Network]] = {}
    operations_subnets: set[ipaddress.IPv4Network] = set()

    for rid in ospf_routers:
        vlans, _ = _router_subinterfaces(nodes[rid])
        router_vlans[rid] = vlans
        if rid != central_router:
            operations_subnets.add(vlans[max(vlans)])
            for nbr, lid in adjacency[rid]:
                if nodes[nbr]["type"] == "Switch" and nbr != central_switch:
                    site_switches[nbr] = rid
                    router_trunks[rid] = lid

    attachments: dict[str, EndpointAttachment] = {}
    for nid in sorted(packet_nodes):
        node = nodes[nid]
        ntype = node["type"]
        if nid in ospf_routers:
            attachments[nid] = EndpointAttachment(
                node_id=nid,
                kind="ospf_router",
                switch_id=None,
                router_id=nid,
                access_link=None,
                trunk_link=None,
                vlan_id=None,
                subnet=None,
                address=None,
                dhcp_enabled=None,
                is_operations=False,
            )
        elif nid == isp_router:
            attachments[nid] = EndpointAttachment(
                node_id=nid,
                kind="isp_router",
                switch_id=None,
                router_id=central_router,
                access_link=isp_link,
                trunk_link=None,
                vlan_id=None,
                subnet=ipaddress.IPv4Network("203.0.113.0/30"),
                address=ipaddress.IPv4Address("203.0.113.2"),
                dhcp_enabled=None,
                is_operations=False,
            )
        elif nid in site_switches:
            rid = site_switches[nid]
            attachments[nid] = EndpointAttachment(
                node_id=nid,
                kind="access_switch",
                switch_id=nid,
                router_id=rid,
                access_link=None,
                trunk_link=router_trunks[rid],
                vlan_id=None,
                subnet=None,
                address=None,
                dhcp_enabled=None,
                is_operations=False,
            )
        elif nid == server_switch:
            attachments[nid] = EndpointAttachment(
                node_id=nid,
                kind="server_switch",
                switch_id=nid,
                router_id=central_router,
                access_link=None,
                trunk_link=server_switch_link,
                vlan_id=None,
                subnet=ipaddress.IPv4Network("192.168.50.0/24"),
                address=None,
                dhcp_enabled=None,
                is_operations=False,
            )
        elif nid == central_switch:
            attachments[nid] = EndpointAttachment(
                node_id=nid,
                kind="backbone_switch",
                switch_id=nid,
                router_id=central_router,
                access_link=None,
                trunk_link=backbone_uplinks[central_router],
                vlan_id=100,
                subnet=ipaddress.IPv4Network("192.168.100.0/24"),
                address=None,
                dhcp_enabled=None,
                is_operations=False,
            )
        elif ntype == "Pc":
            sw_id, access_lid = adjacency[nid][0]
            rid = site_switches[sw_id]
            link = links[access_lid]
            sw_port = link.target_port if link.target == sw_id else link.source_port
            port_num = int(PORT_NUM_RE.search(sw_port).group(1))
            staff_vlan, ops_vlan = sorted(router_vlans[rid])
            vlan_id = staff_vlan if port_num <= 2 else ops_vlan
            subnet = router_vlans[rid][vlan_id]
            ipv4 = node["ipv4"]
            addr = (
                ipaddress.IPv4Address(ipv4["address"]) if ipv4.get("address") else None
            )
            attachments[nid] = EndpointAttachment(
                node_id=nid,
                kind="pc",
                switch_id=sw_id,
                router_id=rid,
                access_link=access_lid,
                trunk_link=router_trunks[rid],
                vlan_id=vlan_id,
                subnet=subnet,
                address=addr,
                dhcp_enabled=bool(ipv4.get("dhcp_enabled")),
                is_operations=vlan_id == ops_vlan,
            )
        elif ntype == "Server":
            nbr, access_lid = adjacency[nid][0]
            ipv4 = node["ipv4"]
            addr = ipaddress.IPv4Address(ipv4["address"])
            net = ipaddress.IPv4Network(f"{addr}/{ipv4['mask']}", strict=False)
            if nbr == server_switch:
                attachments[nid] = EndpointAttachment(
                    node_id=nid,
                    kind="server",
                    switch_id=server_switch,
                    router_id=central_router,
                    access_link=access_lid,
                    trunk_link=server_switch_link,
                    vlan_id=None,
                    subnet=net,
                    address=addr,
                    dhcp_enabled=False,
                    is_operations=False,
                )
            else:
                attachments[nid] = EndpointAttachment(
                    node_id=nid,
                    kind="internet_server",
                    switch_id=None,
                    router_id=central_router,
                    access_link=access_lid,
                    trunk_link=isp_link,
                    vlan_id=None,
                    subnet=net,
                    address=addr,
                    dhcp_enabled=False,
                    is_operations=False,
                )

    return PhysicalGraph(
        snapshot_source=dict(snapshot["source"]),
        nodes=nodes,
        packet_nodes=packet_nodes,
        power_nodes=power_nodes,
        links=links,
        adjacency=adjacency,
        ospf_routers=ospf_routers,
        isp_router=isp_router,
        central_router=central_router,
        central_switch=central_switch,
        server_switch=server_switch,
        backbone_uplinks=backbone_uplinks,
        site_switches=site_switches,
        router_trunks=router_trunks,
        attachments=attachments,
        operations_subnets=frozenset(operations_subnets),
        isp_link=isp_link,
        internet_link=internet_link,
        server_switch_link=server_switch_link,
    )


def build_logical_graph(
    physical: PhysicalGraph, disabled_links: frozenset[str] = frozenset()
) -> LogicalGraph:
    routers = tuple(sorted(physical.ospf_routers))
    adj: dict[str, list[LogicalEdge]] = {rid: [] for rid in routers}

    active_backbone = [
        (rid, lid)
        for rid, lid in sorted(physical.backbone_uplinks.items())
        if lid not in disabled_links
    ]
    for src, src_lid in active_backbone:
        for dst, dst_lid in active_backbone:
            if src == dst:
                continue
            adj[src].append(
                LogicalEdge(
                    source=src,
                    target=dst,
                    cost=1,
                    cost_source="illustrative_model",
                    kind="backbone_vlan100",
                    backup=False,
                    edge_id=f"backbone:{src_lid}+{dst_lid}",
                    physical_nodes=(src, physical.central_switch, dst),
                    physical_links=(src_lid, dst_lid),
                )
            )

    for lid, link in sorted(physical.links.items()):
        if not link.backup or lid in disabled_links:
            continue
        cost = link.cost or 100
        for u, v in ((link.source, link.target), (link.target, link.source)):
            adj[u].append(
                LogicalEdge(
                    source=u,
                    target=v,
                    cost=cost,
                    cost_source=link.cost_source,
                    kind="ospf_backup_link",
                    backup=True,
                    edge_id=lid,
                    physical_nodes=(u, v),
                    physical_links=(lid,),
                )
            )

    sorted_edges = {
        rid: tuple(sorted(edges, key=lambda e: (e.target, e.cost, e.edge_id)))
        for rid, edges in adj.items()
    }
    return LogicalGraph(routers=routers, edges=sorted_edges)


def dijkstra(logical: LogicalGraph, start: str, end: str) -> DijkstraResult:
    if start not in logical.routers or end not in logical.routers:
        raise ValueError("Dijkstra requires OSPF router endpoints.")
    dist: dict[str, int | None] = {r: None for r in logical.routers}
    prev: dict[str, str | None] = {r: None for r in logical.routers}
    prev_edge: dict[str, LogicalEdge | None] = {r: None for r in logical.routers}
    settled: set[str] = set()
    steps: list[dict] = []

    dist[start] = 0
    heap: list[tuple[int, str]] = [(0, start)]

    while heap:
        cur_dist, u = heapq.heappop(heap)
        if u in settled:
            continue
        settled.add(u)
        if u == end:
            steps.append(
                {
                    "step_id": f"dijkstra-{len(steps) + 1:02d}",
                    "current_node": u,
                    "tentative_distances": dict(dist),
                    "examined_neighbor": None,
                    "edge_id": None,
                    "previous_cost": cur_dist,
                    "proposed_cost": cur_dist,
                    "relaxed": False,
                    "predecessor": prev[u],
                    "settled_nodes": sorted(settled),
                }
            )
            break
        neighbors = logical.edges.get(u, ())
        if not neighbors:
            steps.append(
                {
                    "step_id": f"dijkstra-{len(steps) + 1:02d}",
                    "current_node": u,
                    "tentative_distances": dict(dist),
                    "examined_neighbor": None,
                    "edge_id": None,
                    "previous_cost": cur_dist,
                    "proposed_cost": cur_dist,
                    "relaxed": False,
                    "predecessor": prev[u],
                    "settled_nodes": sorted(settled),
                }
            )
            continue
        for edge in neighbors:
            v = edge.target
            if v in settled:
                continue
            prev_cost = dist[v]
            candidate = cur_dist + edge.cost
            relaxed = (
                prev_cost is None
                or candidate < prev_cost
                or (candidate == prev_cost and u < (prev[v] or ""))
            )
            if relaxed:
                dist[v] = candidate
                prev[v] = u
                prev_edge[v] = edge
                heapq.heappush(heap, (candidate, v))
            steps.append(
                {
                    "step_id": f"dijkstra-{len(steps) + 1:02d}",
                    "current_node": u,
                    "tentative_distances": dict(dist),
                    "examined_neighbor": v,
                    "edge_id": edge.edge_id,
                    "previous_cost": prev_cost,
                    "proposed_cost": candidate,
                    "relaxed": relaxed,
                    "predecessor": prev[v],
                    "settled_nodes": sorted(settled),
                }
            )

    if dist[end] is None:
        return DijkstraResult(
            reachable=False,
            logical_path=(),
            edges=(),
            total_cost=None,
            uses_backup=False,
            observed_config_cost=0,
            illustrative_model_cost=0,
            steps=tuple(steps),
        )

    path: list[str] = []
    edges_used: list[LogicalEdge] = []
    cursor: str | None = end
    while cursor is not None:
        path.append(cursor)
        edge = prev_edge[cursor]
        if edge is not None:
            edges_used.append(edge)
        cursor = prev[cursor]
    path.reverse()
    edges_used.reverse()

    observed = sum(e.cost for e in edges_used if e.cost_source == "observed_config")
    illustrative = sum(
        e.cost for e in edges_used if e.cost_source == "illustrative_model"
    )
    return DijkstraResult(
        reachable=True,
        logical_path=tuple(path),
        edges=tuple(edges_used),
        total_cost=dist[end],
        uses_backup=any(e.backup for e in edges_used),
        observed_config_cost=observed,
        illustrative_model_cost=illustrative,
        steps=tuple(steps),
    )


def normalize_protocol(
    protocol: str, mode: str | None = None, port: int | None = None
) -> tuple[str, str, int | None]:
    if not isinstance(protocol, str) or protocol not in SUPPORTED_PROTOCOLS:
        raise ValueError(
            f"Unsupported protocol. Choose from: {', '.join(SUPPORTED_PROTOCOLS)}."
        )
    allowed_modes = PROTOCOL_MODES[protocol]
    resolved_mode = allowed_modes[0] if mode is None else mode
    if not isinstance(resolved_mode, str) or resolved_mode not in allowed_modes:
        raise ValueError(
            f"Invalid mode for {protocol}. Choose from: {', '.join(allowed_modes)}."
        )
    if protocol == "icmp":
        if port is not None:
            raise ValueError("Port must be omitted for icmp (echo).")
        return resolved_mode, "icmp", None
    if protocol == "ftp" and resolved_mode == "passive_data":
        if port is not None:
            raise ValueError("Port must be omitted for ftp (passive_data).")
        return resolved_mode, "tcp", None
    resolved_port = port
    if resolved_port is None:
        resolved_port = (
            20
            if (protocol == "ftp" and resolved_mode == "active_data")
            else DEFAULT_PORTS[protocol]
        )
    if type(resolved_port) is not int or not 1 <= resolved_port <= 65535:
        raise ValueError("Port must be an integer from 1 to 65535.")
    transport = resolved_mode if protocol in ("dns", "other_ip") else "tcp"
    return resolved_mode, transport, resolved_port


def evaluate_server_access_acl(
    physical: PhysicalGraph,
    src: EndpointAttachment,
    dst: EndpointAttachment,
    protocol: str,
    mode: str,
    transport_protocol: str,
    port: int | None,
    crosses_server_egress: bool,
) -> dict:
    base = {
        "evaluated": crosses_server_egress,
        "acl_name": "SERVER-ACCESS",
        "interface": f"{physical.central_router}:GigabitEthernet0/1",
        "direction": "out",
        "transport_protocol": transport_protocol,
        "destination_port": port,
    }
    if not crosses_server_egress:
        return {
            **base,
            "decision": "not_applicable",
            "matched_rule": None,
            "reason": "Traffic does not exit CentralRouter GigabitEthernet0/1 toward 192.168.50.0/24.",
        }

    # Preserve explicit PT-07 labels for unverified protocol behaviors before tuple matching.
    if protocol == "dns" and mode == "tcp":
        return {
            **base,
            "decision": "unsupported",
            "matched_rule": None,
            "reason": "Saved SERVER-ACCESS permits UDP DNS (port 53); TCP DNS fallback is unverified (PT-07).",
        }
    if protocol == "ftp" and mode == "passive_data":
        return {
            **base,
            "decision": "unsupported",
            "matched_rule": None,
            "reason": "Negotiated passive FTP data ports are not modeled or covered by saved SERVER-ACCESS (PT-07).",
        }

    # Match ACL strictly on normalized (transport, dst_ip, port) and source subnet.
    dst_ip = str(dst.address) if dst.address else None
    if transport_protocol == "udp" and dst_ip == "192.168.50.10" and port == 53:
        return {
            **base,
            "decision": "permit",
            "matched_rule": f"permit udp any host {dst_ip} eq 53",
            "reason": "Saved SERVER-ACCESS permits UDP port 53 to DNS (192.168.50.10).",
        }
    if transport_protocol == "tcp" and dst_ip == "192.168.50.20" and port == 80:
        return {
            **base,
            "decision": "permit",
            "matched_rule": f"permit tcp any host {dst_ip} eq 80",
            "reason": "Saved SERVER-ACCESS permits TCP port 80 to HTTP (192.168.50.20).",
        }
    if transport_protocol == "tcp" and dst_ip == "192.168.50.40" and port == 25:
        return {
            **base,
            "decision": "permit",
            "matched_rule": f"permit tcp any host {dst_ip} eq 25",
            "reason": "Saved SERVER-ACCESS permits TCP port 25 (SMTP) to EMAIL (192.168.50.40).",
        }
    if transport_protocol == "tcp" and dst_ip == "192.168.50.40" and port == 110:
        return {
            **base,
            "decision": "permit",
            "matched_rule": f"permit tcp any host {dst_ip} eq 110",
            "reason": "Saved SERVER-ACCESS permits TCP port 110 (POP3) to EMAIL (192.168.50.40).",
        }
    if transport_protocol == "tcp" and dst_ip == "192.168.50.30" and port in (20, 21):
        if src.subnet in physical.operations_subnets:
            return {
                **base,
                "decision": "permit",
                "matched_rule": f"permit tcp {src.subnet} host {dst_ip} range 20 21",
                "reason": f"Source subnet {src.subnet} is an operations VLAN permitted for TCP ports 20-21 to FTP.",
            }
        return {
            **base,
            "decision": "deny",
            "matched_rule": "deny ip any any (implicit)",
            "reason": "Saved SERVER-ACCESS allows TCP ports 20-21 to FTP only from operations VLANs (.11/.21/.31/.41); staff/other sources are denied.",
        }
    if transport_protocol == "icmp" and dst.subnet == ipaddress.IPv4Network(
        "192.168.50.0/24"
    ):
        return {
            **base,
            "decision": "permit",
            "matched_rule": "permit icmp any any",
            "reason": "Saved SERVER-ACCESS permits diagnostic ICMP to the server segment (PT-04).",
        }

    return {
        **base,
        "decision": "deny",
        "matched_rule": "deny ip any any (implicit)",
        "reason": "Traffic does not match any explicit permit entry in saved SERVER-ACCESS and hits implicit deny.",
    }


def _endpoint_assumptions(
    src: EndpointAttachment, dst: EndpointAttachment
) -> list[str]:
    notes: list[str] = []
    for ep in (src, dst):
        if ep.kind == "pc":
            if not ep.dhcp_enabled:
                notes.append(
                    f"{ep.node_id} has dhcp_enabled=false and no saved IPv4 address (PT-01); modeled using switch-port VLAN {ep.vlan_id} ({ep.subnet})."
                )
            else:
                notes.append(
                    f"{ep.node_id} has null saved IPv4 fields in the snapshot (PT-02); modeled using configured DHCP pool {ep.subnet}."
                )
        elif ep.kind in ("isp_router", "internet_server"):
            notes.append(
                "ISP LAN 8.8.8.0/24 is a lab-only simulated address (PT-08); no real external packet is sent."
            )
    return list(dict.fromkeys(notes))


def _attach_links(
    ep: EndpointAttachment, direction: str
) -> tuple[list[str], list[str]]:
    # direction='in' goes endpoint -> ospf_router; 'out' goes ospf_router -> endpoint.
    nodes: list[str] = []
    links: list[str] = []
    if ep.kind in ("pc", "server"):
        nodes = [ep.node_id, ep.switch_id, ep.router_id]
        links = [ep.access_link, ep.trunk_link]
    elif ep.kind in ("access_switch", "server_switch"):
        nodes = [ep.node_id, ep.router_id]
        links = [ep.trunk_link]
    elif ep.kind == "isp_router":
        nodes = [ep.node_id, ep.router_id]
        links = [ep.access_link]
    elif ep.kind == "internet_server":
        nodes = [ep.node_id, "ISP", ep.router_id]
        links = [ep.access_link, ep.trunk_link]
    elif ep.kind == "ospf_router":
        nodes = [ep.node_id]
        links = []
    if direction == "out":
        nodes = list(reversed(nodes))
        links = list(reversed(links))
    return nodes, links


def _local_l2_eligible(src: EndpointAttachment, dst: EndpointAttachment) -> bool:
    if src.switch_id and src.switch_id == dst.switch_id:
        if src.kind == "pc" and dst.kind == "pc":
            return src.vlan_id == dst.vlan_id
        if src.kind == "server" and dst.kind == "server":
            return True
    return False


def _same_site_inter_vlan(src: EndpointAttachment, dst: EndpointAttachment) -> bool:
    return (
        src.kind == "pc"
        and dst.kind == "pc"
        and src.switch_id == dst.switch_id
        and src.vlan_id != dst.vlan_id
    )


def _packet_meta(
    src: EndpointAttachment,
    dst: EndpointAttachment,
    protocol: str,
    mode: str,
    port: int | None,
) -> dict:
    return {
        "protocol": protocol,
        "mode": mode,
        "port": port,
        "source_label": str(src.subnet) if src.subnet else src.node_id,
        "destination_label": str(dst.address or dst.subnet or dst.node_id),
    }


def _backbone_switch_attachment(
    physical: PhysicalGraph,
    other: EndpointAttachment,
    disabled: frozenset[str],
) -> tuple[str | None, str | None]:
    # Attach CentralSwitch to the other endpoint's router if its uplink is active, else CentralRouter.
    candidates = []
    if other.router_id and other.router_id in physical.backbone_uplinks:
        candidates.append((other.router_id, physical.backbone_uplinks[other.router_id]))
    for rid, lid in sorted(physical.backbone_uplinks.items()):
        if rid != other.router_id:
            candidates.append((rid, lid))
    for rid, lid in candidates:
        if lid not in disabled:
            return rid, lid
    return None, None


def _base_trace(
    physical: PhysicalGraph,
    src_id: str,
    dst_id: str,
    protocol: str,
    mode: str,
    transport_protocol: str,
    port: int | None,
    topology_revision: int,
    assumptions: list[str],
) -> dict:
    return {
        "source_id": src_id,
        "destination_id": dst_id,
        "protocol": protocol,
        "mode": mode,
        "port": port,
        "topology_revision": topology_revision,
        "snapshot_provenance": {**physical.snapshot_source},
        "model_assumptions": assumptions,
        "routing_mechanism": "none",
        "path_class": "none",
        "uses_backup": False,
        "route_cost": None,
        "cost_breakdown": {
            "observed_config_cost": 0,
            "illustrative_model_cost": 0,
        },
        "logical_route": [],
        "physical_nodes": [],
        "physical_links": [],
        "outcome": "unreachable",
        "unreachable_reason": None,
        "acl": {
            "evaluated": False,
            "acl_name": "SERVER-ACCESS",
            "interface": f"{physical.central_router}:GigabitEthernet0/1",
            "direction": "out",
            "transport_protocol": transport_protocol,
            "destination_port": port,
            "decision": "not_applicable",
            "matched_rule": None,
            "reason": "Route did not reach CentralRouter GigabitEthernet0/1.",
        },
        "dijkstra_steps": [],
        "steps": [],
    }


def trace_packet(
    physical: PhysicalGraph,
    source_id: str,
    destination_id: str,
    protocol: str,
    mode: str | None = None,
    port: int | None = None,
    disabled_links: frozenset[str] = frozenset(),
    topology_revision: int = 0,
) -> dict:
    if source_id not in physical.nodes or destination_id not in physical.nodes:
        raise LookupError("Unknown topology device.")
    if source_id in physical.power_nodes or destination_id in physical.power_nodes:
        raise ValueError("Auxiliary power devices are excluded from packet routing.")
    if source_id == destination_id:
        raise ValueError("Choose two distinct packet-network devices.")

    resolved_mode, transport_protocol, resolved_port = normalize_protocol(
        protocol, mode, port
    )
    src = physical.attachments[source_id]
    dst = physical.attachments[destination_id]
    assumptions = _endpoint_assumptions(src, dst)
    pkt = _packet_meta(src, dst, protocol, resolved_mode, resolved_port)
    result = _base_trace(
        physical,
        source_id,
        destination_id,
        protocol,
        resolved_mode,
        transport_protocol,
        resolved_port,
        topology_revision,
        assumptions,
    )

    # Direct adjacent physical hop (skip for OSPF router pairs and CentralRouter -> SSwitch
    # so OSPF peers route through Dijkstra and server egress enforces SERVER-ACCESS).
    direct_link = None
    if not (
        (source_id in physical.ospf_routers and destination_id in physical.ospf_routers)
        or (
            source_id == physical.central_router
            and destination_id == physical.server_switch
        )
    ):
        direct_link = next(
            (
                lid
                for nbr, lid in physical.adjacency[source_id]
                if nbr == destination_id
            ),
            None,
        )
    if direct_link is not None:
        if direct_link in disabled_links:
            result["unreachable_reason"] = f"direct_link_disabled:{direct_link}"
            result["steps"] = [
                {
                    "id": "step-01",
                    "kind": "link_failure",
                    "title": f"{direct_link} disabled",
                    "explanation": f"Direct link {direct_link} between {source_id} and {destination_id} is disabled in this session overlay.",
                    "nodes": [source_id, destination_id],
                    "links": [direct_link],
                    "packet": pkt,
                    "decision": "unreachable",
                }
            ]
            return result
        result["routing_mechanism"] = "direct_link"
        result["path_class"] = "local"
        result["uses_backup"] = False
        result["route_cost"] = 0
        result["logical_route"] = []
        result["physical_nodes"] = [source_id, destination_id]
        result["physical_links"] = [direct_link]
        result["outcome"] = "permitted"
        result["steps"] = [
            {
                "id": "step-01",
                "kind": "direct_hop",
                "title": f"Transmit across {direct_link}",
                "explanation": f"Direct physical link {direct_link} connects {source_id} and {destination_id}.",
                "nodes": [source_id, destination_id],
                "links": [direct_link],
                "packet": pkt,
                "decision": "permitted",
            }
        ]
        return result

    if _local_l2_eligible(src, dst):
        needed = [src.access_link, dst.access_link]
        blocked = [lid for lid in needed if lid in disabled_links]
        if blocked:
            result["routing_mechanism"] = "local_l2"
            result["unreachable_reason"] = f"access_link_disabled:{blocked[0]}"
            result["steps"] = [
                {
                    "id": "step-01",
                    "kind": "link_failure",
                    "title": f"Local access link {blocked[0]} disabled",
                    "explanation": f"Local Layer 2 switching on {src.switch_id} cannot complete because {blocked[0]} is disabled.",
                    "nodes": [source_id, src.switch_id, destination_id],
                    "links": blocked,
                    "packet": pkt,
                    "decision": "unreachable",
                }
            ]
            return result
        result["routing_mechanism"] = "local_l2"
        result["path_class"] = "local"
        result["route_cost"] = 0
        result["physical_nodes"] = [source_id, src.switch_id, destination_id]
        result["physical_links"] = needed
        result["outcome"] = "permitted"
        result["steps"] = [
            {
                "id": "step-01",
                "kind": "l2_switching",
                "title": f"Switch locally via {src.switch_id}",
                "explanation": f"{source_id} and {destination_id} share Layer 2 broadcast domain on {src.switch_id}.",
                "nodes": [source_id, src.switch_id, destination_id],
                "links": needed,
                "packet": pkt,
                "decision": "permitted",
            }
        ]
        return result

    if _same_site_inter_vlan(src, dst):
        needed = [src.access_link, src.trunk_link, dst.access_link]
        blocked = [lid for lid in needed if lid in disabled_links]
        result["routing_mechanism"] = "local_router_on_a_stick"
        if blocked:
            result["unreachable_reason"] = f"local_intervlan_link_disabled:{blocked[0]}"
            result["steps"] = [
                {
                    "id": "step-01",
                    "kind": "link_failure",
                    "title": f"Inter-VLAN link {blocked[0]} disabled",
                    "explanation": f"Router-on-a-stick between VLAN {src.vlan_id} and VLAN {dst.vlan_id} via {src.router_id} failed on {blocked[0]}.",
                    "nodes": [source_id, src.switch_id, src.router_id],
                    "links": blocked,
                    "packet": pkt,
                    "decision": "unreachable",
                }
            ]
            return result
        result["path_class"] = "local"
        result["route_cost"] = 0
        result["logical_route"] = [src.router_id]
        result["physical_nodes"] = [
            source_id,
            src.switch_id,
            src.router_id,
            src.switch_id,
            destination_id,
        ]
        result["physical_links"] = [
            src.access_link,
            src.trunk_link,
            src.trunk_link,
            dst.access_link,
        ]
        result["outcome"] = "permitted"
        result["steps"] = [
            {
                "id": "step-01",
                "kind": "trunk_ingress",
                "title": f"Tag VLAN {src.vlan_id} to {src.router_id}",
                "explanation": f"{src.switch_id} forwards {source_id} frame over trunk {src.trunk_link} to {src.router_id}.",
                "nodes": [source_id, src.switch_id, src.router_id],
                "links": [src.access_link, src.trunk_link],
                "packet": pkt,
                "decision": "forward",
            },
            {
                "id": "step-02",
                "kind": "intervlan_egress",
                "title": f"Route to VLAN {dst.vlan_id} ({destination_id})",
                "explanation": f"{src.router_id} routes between subinterfaces .{src.vlan_id} and .{dst.vlan_id} back over {src.trunk_link} to {destination_id}.",
                "nodes": [src.router_id, src.switch_id, destination_id],
                "links": [src.trunk_link, dst.access_link],
                "packet": pkt,
                "decision": "permitted",
            },
        ]
        return result

    # Resolve source and destination ingress/egress into OSPF domain.
    if src.kind == "backbone_switch":
        start_router, src_backbone_link = _backbone_switch_attachment(
            physical, dst, disabled_links
        )
        if start_router is None:
            result["unreachable_reason"] = "backbone_switch_isolated"
            return result
        in_nodes, in_links = [source_id, start_router], [src_backbone_link]
    else:
        in_nodes, in_links = _attach_links(src, "in")
        start_router = src.router_id

    if dst.kind == "backbone_switch":
        end_router, dst_backbone_link = _backbone_switch_attachment(
            physical, src, disabled_links
        )
        if end_router is None:
            result["unreachable_reason"] = "backbone_switch_isolated"
            return result
        out_nodes, out_links = [end_router, destination_id], [dst_backbone_link]
    else:
        out_nodes, out_links = _attach_links(dst, "out")
        end_router = dst.router_id

    for lid in in_links:
        if lid in disabled_links:
            result["unreachable_reason"] = f"source_attachment_disabled:{lid}"
            result["steps"] = [
                {
                    "id": "step-01",
                    "kind": "link_failure",
                    "title": f"Source attachment {lid} disabled",
                    "explanation": f"Traffic from {source_id} cannot reach {start_router} because {lid} is disabled.",
                    "nodes": in_nodes,
                    "links": [lid],
                    "packet": pkt,
                    "decision": "unreachable",
                }
            ]
            return result

    for lid in out_links:
        if lid in disabled_links:
            result["unreachable_reason"] = f"destination_attachment_disabled:{lid}"
            result["steps"] = [
                {
                    "id": "step-01",
                    "kind": "link_failure",
                    "title": f"Destination attachment {lid} disabled",
                    "explanation": f"Router {end_router} cannot reach {destination_id} because {lid} is disabled.",
                    "nodes": out_nodes,
                    "links": [lid],
                    "packet": pkt,
                    "decision": "unreachable",
                }
            ]
            return result

    logical = build_logical_graph(physical, disabled_links)
    dijk = dijkstra(logical, start_router, end_router)
    result["dijkstra_steps"] = list(dijk.steps)

    uses_static_isp = src.kind in ("isp_router", "internet_server") or dst.kind in (
        "isp_router",
        "internet_server",
    )
    if uses_static_isp and len(dijk.edges) > 0:
        result["routing_mechanism"] = "ospf_plus_static_default"
    elif uses_static_isp:
        result["routing_mechanism"] = "static_default"
    elif len(dijk.edges) == 0:
        result["routing_mechanism"] = "direct_attachment"
    else:
        result["routing_mechanism"] = "ospf"

    if not dijk.reachable:
        result["unreachable_reason"] = "no_ospf_route"
        result["steps"] = [
            {
                "id": "step-01",
                "kind": "routing_failure",
                "title": f"No OSPF route from {start_router} to {end_router}",
                "explanation": f"OSPF Area 0 graph has no active path between {start_router} and {end_router} under current link overrides.",
                "nodes": [start_router, end_router],
                "links": [],
                "packet": pkt,
                "decision": "unreachable",
            }
        ]
        return result

    if uses_static_isp:
        assumptions.append(
            "Static default routing and conceptual CentralRouter GigabitEthernet0/2 PAT (203.0.113.1) handle the ISP boundary; per-flow NAT tables are deferred to M05."
        )
        result["model_assumptions"] = list(dict.fromkeys(assumptions))

    # Assemble physical path without duplicating connecting nodes or backbone segments.
    phys_nodes = list(in_nodes)
    phys_links = list(in_links)
    for edge in dijk.edges:
        phys_nodes.extend(edge.physical_nodes[1:])
        phys_links.extend(edge.physical_links)
    phys_nodes.extend(out_nodes[1:])
    phys_links.extend(out_links)

    result["logical_route"] = list(dijk.logical_path)
    result["route_cost"] = dijk.total_cost
    result["uses_backup"] = dijk.uses_backup
    result["cost_breakdown"] = {
        "observed_config_cost": dijk.observed_config_cost,
        "illustrative_model_cost": dijk.illustrative_model_cost,
    }
    if dijk.uses_backup:
        result["path_class"] = "backup"
    elif len(dijk.edges) > 0:
        result["path_class"] = "primary"
    else:
        result["path_class"] = "local"

    steps: list[dict] = []
    if in_links:
        steps.append(
            {
                "id": f"step-{len(steps) + 1:02d}",
                "kind": "ingress",
                "title": f"Enter {start_router} from {source_id}",
                "explanation": f"{source_id} reaches ingress router {start_router} via {', '.join(in_links)}.",
                "nodes": in_nodes,
                "links": in_links,
                "packet": pkt,
                "decision": "forward",
            }
        )

    for edge in dijk.edges:
        steps.append(
            {
                "id": f"step-{len(steps) + 1:02d}",
                "kind": "ospf_hop",
                "title": f"{edge.source} → {edge.target} ({edge.kind})",
                "explanation": (
                    f"OSPF routes from {edge.source} to {edge.target} across {', '.join(edge.physical_links)} "
                    f"(cost {edge.cost}, {edge.cost_source})."
                ),
                "nodes": list(edge.physical_nodes),
                "links": list(edge.physical_links),
                "packet": pkt,
                "decision": "forward",
            }
        )

    # Check whether traffic exits CentralRouter GigabitEthernet0/1 toward the server segment.
    crosses_server_egress = False
    egress_idx = None
    for idx, lid in enumerate(phys_links):
        if (
            lid == physical.server_switch_link
            and phys_nodes[idx] == physical.central_router
            and phys_nodes[idx + 1] == physical.server_switch
        ):
            crosses_server_egress = True
            egress_idx = idx
            break

    acl = evaluate_server_access_acl(
        physical,
        src,
        dst,
        protocol,
        resolved_mode,
        transport_protocol,
        resolved_port,
        crosses_server_egress,
    )
    result["acl"] = acl

    if acl["decision"] in ("deny", "unsupported"):
        # Truncate physical path at CentralRouter where outbound ACL inspects the packet.
        result["physical_nodes"] = phys_nodes[: egress_idx + 1]
        result["physical_links"] = phys_links[:egress_idx]
        result["outcome"] = (
            "blocked_by_acl" if acl["decision"] == "deny" else "unsupported"
        )
        steps.append(
            {
                "id": f"step-{len(steps) + 1:02d}",
                "kind": "acl_evaluation",
                "title": f"SERVER-ACCESS {acl['decision']} at {physical.central_router}",
                "explanation": acl["reason"],
                "nodes": [physical.central_router, physical.server_switch],
                "links": [physical.server_switch_link],
                "packet": pkt,
                "decision": result["outcome"],
            }
        )
        result["steps"] = steps
        return result

    result["physical_nodes"] = phys_nodes
    result["physical_links"] = phys_links
    result["outcome"] = "permitted"
    assumptions.append(
        "Permitted packet path reflects modeled IP/transport forwarding and SERVER-ACCESS matching only, not a verified TCP handshake, DNS resolution, SMTP delivery or FTP transfer."
    )
    result["model_assumptions"] = list(dict.fromkeys(assumptions))

    if acl["evaluated"]:
        steps.append(
            {
                "id": f"step-{len(steps) + 1:02d}",
                "kind": "acl_evaluation",
                "title": f"SERVER-ACCESS permit at {physical.central_router}",
                "explanation": acl["reason"],
                "nodes": [physical.central_router, physical.server_switch],
                "links": [physical.server_switch_link],
                "packet": pkt,
                "decision": "permit",
            }
        )

    if out_links:
        steps.append(
            {
                "id": f"step-{len(steps) + 1:02d}",
                "kind": "egress",
                "title": f"Deliver to {destination_id}",
                "explanation": f"{end_router} delivers packet to {destination_id} via {', '.join(out_links)}.",
                "nodes": out_nodes,
                "links": out_links,
                "packet": pkt,
                "decision": "permitted",
            }
        )

    result["steps"] = steps
    return result


def evaluate_departments(
    physical: PhysicalGraph,
    disabled_links: frozenset[str] = frozenset(),
    topology_revision: int = 0,
) -> dict[str, dict]:
    results = {}
    for dept_id, (router_id, endpoint_id) in DEPARTMENT_ROUTERS.items():
        r_trace = trace_packet(
            physical,
            REPRESENTATIVE_ORIGIN,
            router_id,
            "icmp",
            disabled_links=disabled_links,
            topology_revision=topology_revision,
        )
        e_trace = trace_packet(
            physical,
            REPRESENTATIVE_ORIGIN,
            endpoint_id,
            "icmp",
            disabled_links=disabled_links,
            topology_revision=topology_revision,
        )
        router_ok = r_trace["outcome"] == "permitted"
        endpoint_ok = e_trace["outcome"] == "permitted"
        results[dept_id] = {
            "reachability": "modeled_reachable"
            if endpoint_ok
            else "modeled_unreachable",
            "router_reachable": router_ok,
            "endpoint_reachable": endpoint_ok,
            "representative_origin": REPRESENTATIVE_ORIGIN,
            "representative_endpoint": endpoint_id,
            "route_cost": e_trace["route_cost"]
            if endpoint_ok
            else r_trace["route_cost"],
            "uses_backup": e_trace["uses_backup"]
            if endpoint_ok
            else r_trace["uses_backup"],
            "reachability_source": "educational_simulation",
        }
    return results
