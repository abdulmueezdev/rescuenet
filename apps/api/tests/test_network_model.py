import json
from pathlib import Path

import pytest

from rescuenet.network_model import (
    LogicalEdge,
    LogicalGraph,
    build_logical_graph,
    build_physical_graph,
    dijkstra,
    evaluate_departments,
    model_provenance,
    trace_packet,
)
from rescuenet.topology import DIGEST

SNAPSHOT_PATH = Path(__file__).resolve().parents[3] / "network/topology.snapshot.json"


@pytest.fixture(scope="module")
def physical():
    return build_physical_graph(json.loads(SNAPSHOT_PATH.read_text()))


def test_physical_and_logical_graph_separation(physical):
    assert len(physical.nodes) == 36
    assert len(physical.packet_nodes) == 33
    assert len(physical.power_nodes) == 3
    assert len(physical.links) == 34
    assert physical.ospf_routers == frozenset(
        {"CentralRouter", "HRouter", "PRouter", "FRouter", "RRouter"}
    )
    assert physical.isp_router == "ISP"

    logical = build_logical_graph(physical)
    assert set(logical.routers) == set(physical.ospf_routers)
    assert "ISP" not in logical.routers
    assert "CentralSwitch" not in logical.routers
    assert "HSwitch" not in logical.routers
    assert "HTTP" not in logical.routers
    assert physical.links["link-33"].cost == 100
    assert physical.links["link-34"].cost == 100
    assert physical.links["link-33"].cost_source == "observed_config"
    assert physical.links["link-26"].cost_source == "illustrative_model"


def test_dijkstra_deterministic_lexical_tie_breaking():
    # Equal-cost paths R1 -> A -> R4 (cost 2) vs R1 -> B -> R4 (cost 2): A < B wins.
    edges = {
        "A": (
            LogicalEdge(
                "A",
                "R4",
                1,
                "illustrative_model",
                "test",
                False,
                "e-a4",
                ("A", "R4"),
                ("l2",),
            ),
        ),
        "B": (
            LogicalEdge(
                "B",
                "R4",
                1,
                "illustrative_model",
                "test",
                False,
                "e-b4",
                ("B", "R4"),
                ("l4",),
            ),
        ),
        "R1": (
            LogicalEdge(
                "R1",
                "A",
                1,
                "illustrative_model",
                "test",
                False,
                "e-1a",
                ("R1", "A"),
                ("l1",),
            ),
            LogicalEdge(
                "R1",
                "B",
                1,
                "illustrative_model",
                "test",
                False,
                "e-1b",
                ("R1", "B"),
                ("l3",),
            ),
        ),
        "R4": (),
    }
    graph = LogicalGraph(routers=("A", "B", "R1", "R4"), edges=edges)
    res = dijkstra(graph, "R1", "R4")
    assert res.reachable
    assert res.logical_path == ("R1", "A", "R4")
    assert res.total_cost == 2
    assert res.steps[0]["step_id"] == "dijkstra-01"
    assert res.steps[-1]["current_node"] == "R4"


def test_normal_and_failover_scenarios_bidirectional(physical):
    # Normal hospital route
    for src, dst in (("HTTP", "HOp1"), ("HOp1", "HTTP")):
        normal = trace_packet(physical, src, dst, "http" if dst == "HTTP" else "icmp")
        assert normal["outcome"] == "permitted"
        assert normal["path_class"] == "primary"
        assert not normal["uses_backup"]
        assert normal["route_cost"] == 1
        assert normal["cost_breakdown"] == {
            "observed_config_cost": 0,
            "illustrative_model_cost": 1,
        }
        assert len(normal["physical_links"]) == len(set(normal["physical_links"]))
        assert "link-26" in normal["physical_links"]
        assert "link-30" in normal["physical_links"]

    # Hospital primary failure (disable link-26) -> reroutes via PRouter + link-33 (cost 101)
    for src, dst in (("HTTP", "HOp1"), ("HOp1", "HTTP")):
        failover = trace_packet(
            physical,
            src,
            dst,
            "http" if dst == "HTTP" else "icmp",
            disabled_links=frozenset({"link-26"}),
            topology_revision=1,
        )
        assert failover["outcome"] == "permitted"
        assert failover["path_class"] == "backup"
        assert failover["uses_backup"] is True
        assert failover["route_cost"] == 101
        assert failover["cost_breakdown"] == {
            "observed_config_cost": 100,
            "illustrative_model_cost": 1,
        }
        assert "PRouter" in failover["logical_route"]
        assert "link-33" in failover["physical_links"]
        assert "link-27" in failover["physical_links"]
        assert "link-30" in failover["physical_links"]
        assert failover["topology_revision"] == 1

    # Hospital disconnected (link-26 + link-33 disabled)
    for src, dst in (("HTTP", "HOp1"), ("HOp1", "HTTP")):
        isolated = trace_packet(
            physical,
            src,
            dst,
            "icmp",
            disabled_links=frozenset({"link-26", "link-33"}),
        )
        assert isolated["outcome"] == "unreachable"
        assert isolated["unreachable_reason"] == "no_ospf_route"
        assert isolated["routing_mechanism"] == "ospf"
        assert isolated["route_cost"] is None

    # Fire primary failure (link-28 disabled) -> reroutes via RRouter + link-34 (cost 101)
    for src, dst in (("HTTP", "FOp1"), ("FOp1", "HTTP")):
        fire_fail = trace_packet(
            physical,
            src,
            dst,
            "http" if dst == "HTTP" else "icmp",
            disabled_links=frozenset({"link-28"}),
        )
        assert fire_fail["outcome"] == "permitted"
        assert fire_fail["uses_backup"] is True
        assert fire_fail["route_cost"] == 101
        assert "RRouter" in fire_fail["logical_route"]
        assert "link-34" in fire_fail["physical_links"]

    # Restoration recovers primary cost-1 route
    restored = trace_packet(physical, "HTTP", "HOp1", "icmp")
    assert restored["outcome"] == "permitted"
    assert restored["route_cost"] == 1
    assert not restored["uses_backup"]


def test_core_server_and_access_failures(physical):
    # Central backbone SPOF: link-30 disabled isolates all departments from CentralRouter/HTTP
    for ep in ("HOp1", "POp1", "FOp1", "ROp1", "HRouter"):
        res = trace_packet(
            physical, "HTTP", ep, "icmp", disabled_links=frozenset({"link-30"})
        )
        assert res["outcome"] == "unreachable"
        assert res["unreachable_reason"] == "no_ospf_route"
    # With only link-30 down, branches still reach each other across CentralSwitch (cost 1),
    # whereas disabling link-26 + link-30 forces HOp1 <-> POp1 onto backup link-33 (cost 100).
    branch_via_switch = trace_packet(
        physical, "HOp1", "POp1", "icmp", disabled_links=frozenset({"link-30"})
    )
    assert branch_via_switch["outcome"] == "permitted"
    assert branch_via_switch["route_cost"] == 1
    assert branch_via_switch["uses_backup"] is False

    branch_via_backup = trace_packet(
        physical,
        "HOp1",
        "POp1",
        "icmp",
        disabled_links=frozenset({"link-26", "link-30"}),
    )
    assert branch_via_backup["outcome"] == "permitted"
    assert branch_via_backup["uses_backup"] is True
    assert branch_via_backup["route_cost"] == 100

    # Same-site inter-VLAN router-on-a-stick (HStaff1 -> HOp1)
    intervlan = trace_packet(physical, "HStaff1", "HOp1", "icmp")
    assert intervlan["outcome"] == "permitted"
    assert intervlan["routing_mechanism"] == "local_router_on_a_stick"
    assert intervlan["route_cost"] == 0
    assert intervlan["logical_route"] == ["HRouter"]
    assert (
        trace_packet(
            physical, "HStaff1", "HOp1", "icmp", disabled_links=frozenset({"link-19"})
        )["outcome"]
        == "unreachable"
    )

    # Server network failure: link-14 isolates all servers while router adjacencies stay healthy
    assert (
        trace_packet(
            physical, "HOp1", "HTTP", "http", disabled_links=frozenset({"link-14"})
        )["outcome"]
        == "unreachable"
    )
    assert (
        trace_packet(
            physical,
            "HRouter",
            "PRouter",
            "icmp",
            disabled_links=frozenset({"link-14"}),
        )["outcome"]
        == "permitted"
    )
    # Individual server link failure: link-10 isolates HTTP, DNS via link-12 still works
    assert (
        trace_packet(
            physical, "HOp1", "HTTP", "http", disabled_links=frozenset({"link-10"})
        )["outcome"]
        == "unreachable"
    )
    assert (
        trace_packet(
            physical, "HOp1", "DNS", "dns", disabled_links=frozenset({"link-10"})
        )["outcome"]
        == "permitted"
    )

    # Access network failure: disable trunk link-19 -> HRouter reachable, HOp1 unreachable;
    # same-VLAN local switching HStaff1 <-> HStaff2 remains reachable.
    depts = evaluate_departments(physical, disabled_links=frozenset({"link-19"}))
    assert depts["hospital"]["router_reachable"] is True
    assert depts["hospital"]["endpoint_reachable"] is False
    assert depts["hospital"]["reachability"] == "modeled_unreachable"
    assert (
        trace_packet(
            physical,
            "HStaff1",
            "HStaff2",
            "icmp",
            disabled_links=frozenset({"link-19"}),
        )["outcome"]
        == "permitted"
    )
    # Single PC link failure: link-17 isolates HOp1 while HStaff1 still reaches HTTP
    assert (
        trace_packet(
            physical, "HTTP", "HOp1", "icmp", disabled_links=frozenset({"link-17"})
        )["outcome"]
        == "unreachable"
    )
    assert (
        trace_packet(
            physical, "HStaff1", "HTTP", "http", disabled_links=frozenset({"link-17"})
        )["outcome"]
        == "permitted"
    )


def test_acl_policies_and_static_isp_and_assumptions(physical):
    # Permitted server flows
    assert (
        trace_packet(physical, "HStaff1", "DNS", "dns", "udp", 53)["outcome"]
        == "permitted"
    )
    assert (
        trace_packet(physical, "HStaff1", "HTTP", "http", "tcp", 80)["outcome"]
        == "permitted"
    )
    assert (
        trace_packet(physical, "HStaff1", "EMAIL", "smtp", "tcp", 25)["outcome"]
        == "permitted"
    )
    assert (
        trace_packet(physical, "HStaff1", "EMAIL", "pop3", "tcp", 110)["outcome"]
        == "permitted"
    )
    assert trace_packet(physical, "HStaff1", "HTTP", "icmp")["outcome"] == "permitted"

    # Operations VLANs allowed FTP 20 & 21; Staff VLANs denied by SERVER-ACCESS
    for op_pc in ("HOp1", "POp1", "FOp1", "ROp1"):
        for port, mode in ((21, "control"), (20, "active_data")):
            res = trace_packet(physical, op_pc, "FTP", "ftp", mode, port)
            assert res["outcome"] == "permitted"
            assert res["acl"]["decision"] == "permit"

    for staff_pc in ("HStaff1", "PStaff1", "FStaff1", "RStaff1"):
        blocked = trace_packet(physical, staff_pc, "FTP", "ftp", "control", 21)
        assert blocked["outcome"] == "blocked_by_acl"
        assert blocked["acl"]["decision"] == "deny"
        assert blocked["physical_nodes"][-1] == "CentralRouter"

    # Other IP traffic to server segment is denied
    other = trace_packet(physical, "HOp1", "HTTP", "other_ip", "tcp", 443)
    assert other["outcome"] == "blocked_by_acl"
    assert other["acl"]["decision"] == "deny"

    # Unsupported PT-07 protocol modes
    assert (
        trace_packet(physical, "HOp1", "DNS", "dns", "tcp", 53)["outcome"]
        == "unsupported"
    )
    assert (
        trace_packet(physical, "HOp1", "FTP", "ftp", "passive_data")["outcome"]
        == "unsupported"
    )

    # Reverse direction does not cross CentralRouter G0/1 outbound -> ACL not_applicable
    rev = trace_packet(physical, "HTTP", "HOp1", "http")
    assert rev["acl"]["decision"] == "not_applicable"
    assert rev["outcome"] == "permitted"

    # Static ISP segment
    isp = trace_packet(physical, "HOp1", "Internet", "http")
    assert isp["outcome"] == "permitted"
    assert isp["routing_mechanism"] == "ospf_plus_static_default"
    assert "ISP" in isp["physical_nodes"]
    assert any("8.8.8.0/24" in note for note in isp["model_assumptions"])
    assert (
        trace_packet(
            physical, "HOp1", "Internet", "http", disabled_links=frozenset({"link-31"})
        )["outcome"]
        == "unreachable"
    )

    # PT-01 disabled DHCP flagged on PStaff1, HOp2, POp2
    for pc in ("PStaff1", "HOp2", "POp2"):
        res = trace_packet(physical, pc, "HTTP", "http")
        assert any("dhcp_enabled=false" in note for note in res["model_assumptions"])

    # Invalid/power/unknown endpoints
    with pytest.raises(ValueError):
        trace_packet(physical, "Power Distribution Device0", "HTTP", "http")
    with pytest.raises(ValueError):
        trace_packet(physical, "HOp1", "HOp1", "http")
    with pytest.raises(LookupError):
        trace_packet(physical, "NoSuchDevice", "HTTP", "http")


def test_ospf_peer_dijkstra_and_server_switch_acl(physical):
    # Direct OSPF backup peers prefer cost-1 CentralSwitch primary over cost-100 backup links.
    for src, dst in (("HRouter", "PRouter"), ("PRouter", "HRouter")):
        primary = trace_packet(physical, src, dst, "icmp")
        assert primary["outcome"] == "permitted"
        assert primary["route_cost"] == 1
        assert primary["uses_backup"] is False
        assert primary["path_class"] == "primary"
        assert primary["dijkstra_steps"]
        assert primary["physical_nodes"] == [src, "CentralSwitch", dst]

    for src, dst in (("FRouter", "RRouter"), ("RRouter", "FRouter")):
        primary = trace_packet(physical, src, dst, "icmp")
        assert primary["outcome"] == "permitted"
        assert primary["route_cost"] == 1
        assert primary["uses_backup"] is False
        assert primary["path_class"] == "primary"
        assert primary["dijkstra_steps"]

    # Disabling backup link-33 keeps HRouter -> PRouter reachable via CentralSwitch.
    no_backup = trace_packet(
        physical, "HRouter", "PRouter", "icmp", disabled_links=frozenset({"link-33"})
    )
    assert no_backup["outcome"] == "permitted"
    assert no_backup["route_cost"] == 1
    assert no_backup["uses_backup"] is False

    # Disabling primary uplink forces HRouter -> PRouter onto link-33 and FRouter -> RRouter onto link-34.
    hp_failover = trace_packet(
        physical, "HRouter", "PRouter", "icmp", disabled_links=frozenset({"link-26"})
    )
    assert hp_failover["outcome"] == "permitted"
    assert hp_failover["route_cost"] == 100
    assert hp_failover["uses_backup"] is True
    assert hp_failover["path_class"] == "backup"
    assert hp_failover["physical_links"] == ["link-33"]

    fr_failover = trace_packet(
        physical, "FRouter", "RRouter", "icmp", disabled_links=frozenset({"link-28"})
    )
    assert fr_failover["outcome"] == "permitted"
    assert fr_failover["route_cost"] == 100
    assert fr_failover["uses_backup"] is True
    assert fr_failover["path_class"] == "backup"
    assert fr_failover["physical_links"] == ["link-34"]

    # CentralRouter -> HTTP enforces SERVER-ACCESS outbound ACL; Layer 2 switches reject IP tracing (CTO-21).
    blocked = trace_packet(physical, "CentralRouter", "HTTP", "other_ip")
    assert blocked["outcome"] == "blocked_by_acl"
    assert blocked["acl"]["decision"] == "deny"

    permitted = trace_packet(physical, "CentralRouter", "HTTP", "http")
    assert permitted["outcome"] == "permitted"
    assert permitted["acl"]["decision"] == "permit"

    for sw in ("CentralSwitch", "HSwitch", "PSwitch", "FSwitch", "RSwitch", "SSwitch"):
        with pytest.raises(ValueError, match="Layer 2 switches"):
            trace_packet(physical, sw, "HTTP", "icmp")
        with pytest.raises(ValueError, match="Layer 2 switches"):
            trace_packet(physical, "CentralRouter", sw, "icmp")


def test_acl_transport_tuple_equivalence_and_bounds(physical):
    # CTO-20: equivalent IP/transport tuples yield identical SERVER-ACCESS decisions.
    http_named = trace_packet(physical, "HOp1", "HTTP", "http", "tcp", 80)
    http_other = trace_packet(physical, "HOp1", "HTTP", "other_ip", "tcp", 80)
    assert http_named["outcome"] == http_other["outcome"] == "permitted"
    assert http_named["acl"] == http_other["acl"]
    assert http_named["acl"]["transport_protocol"] == "tcp"
    assert http_named["acl"]["destination_port"] == 80

    dns_named = trace_packet(physical, "HStaff1", "DNS", "dns", "udp", 53)
    dns_other = trace_packet(physical, "HStaff1", "DNS", "other_ip", "udp", 53)
    assert dns_named["outcome"] == dns_other["outcome"] == "permitted"
    assert dns_named["acl"] == dns_other["acl"]

    for proto, port in (("smtp", 25), ("pop3", 110)):
        named = trace_packet(physical, "HStaff1", "EMAIL", proto, "tcp", port)
        other = trace_packet(physical, "HStaff1", "EMAIL", "other_ip", "tcp", port)
        assert named["outcome"] == other["outcome"] == "permitted"
        assert named["acl"] == other["acl"]

    for mode, port in (("control", 21), ("active_data", 20)):
        op_named = trace_packet(physical, "HOp1", "FTP", "ftp", mode, port)
        op_other = trace_packet(physical, "HOp1", "FTP", "other_ip", "tcp", port)
        assert op_named["outcome"] == op_other["outcome"] == "permitted"
        assert op_named["acl"] == op_other["acl"]

        staff_named = trace_packet(physical, "HStaff1", "FTP", "ftp", mode, port)
        staff_other = trace_packet(physical, "HStaff1", "FTP", "other_ip", "tcp", port)
        assert staff_named["outcome"] == staff_other["outcome"] == "blocked_by_acl"
        assert staff_named["acl"] == staff_other["acl"]

    # Contradictory port or wrong transport protocol is denied by tuple rules.
    assert (
        trace_packet(physical, "HOp1", "HTTP", "http", "tcp", 443)["acl"]
        == (trace_packet(physical, "HOp1", "HTTP", "other_ip", "tcp", 443)["acl"])
    )
    assert (
        trace_packet(physical, "HOp1", "HTTP", "dns", "udp", 80)["outcome"]
        == "blocked_by_acl"
    )
    assert (
        trace_packet(physical, "HOp1", "DNS", "http", "tcp", 53)["outcome"]
        == "blocked_by_acl"
    )

    # Reverse flow does not exit CentralRouter G0/1 outbound -> ACL not_applicable.
    assert (
        trace_packet(physical, "HTTP", "HOp1", "other_ip", "tcp", 80)["acl"]["decision"]
        == "not_applicable"
    )
    # Unsupported PT-07 protocol modes stay explicitly labeled.
    assert (
        trace_packet(physical, "HOp1", "DNS", "dns", "tcp", 53)["acl"]["decision"]
        == "unsupported"
    )
    assert (
        trace_packet(physical, "HOp1", "FTP", "ftp", "passive_data")["acl"]["decision"]
        == "unsupported"
    )


def test_all_valid_endpoint_pairs_and_provenance(physical):
    expected_prov = model_provenance(physical)
    assert expected_prov == {
        "source": "educational_simulation",
        "snapshot_source": "cnproject.pkt",
        "snapshot_sha256": DIGEST,
        "runtime_verified": False,
        "backbone_illustrative_cost": 1,
        "backup_observed_cost": 100,
    }

    # Static ISP edge behaves cleanly without CentralRouter hairpinning.
    isp_internet = trace_packet(physical, "ISP", "Internet", "http")
    assert isp_internet["outcome"] == "permitted"
    assert isp_internet["routing_mechanism"] == "static_default"
    assert isp_internet["physical_nodes"] == ["ISP", "Internet"]
    assert isp_internet["physical_links"] == ["link-32"]

    endpoints = sorted(
        nid
        for nid, node in physical.nodes.items()
        if node["type"] not in ("Switch", "Power Distribution Device")
    )
    assert len(endpoints) == 27

    for disabled in (
        frozenset(),
        frozenset({"link-26"}),
        frozenset({"link-28"}),
        frozenset({"link-30"}),
        frozenset({"link-14"}),
    ):
        for src in endpoints:
            for dst in endpoints:
                if src == dst:
                    continue
                tr = trace_packet(physical, src, dst, "icmp", disabled_links=disabled)
                assert tr["model_provenance"] == expected_prov
                nodes = tr["physical_nodes"]
                links = tr["physical_links"]
                if not nodes:
                    assert links == []
                    continue
                assert len(nodes) == len(links) + 1
                for idx, lid in enumerate(links):
                    assert lid in physical.links
                    assert lid not in disabled
                    edge = physical.links[lid]
                    assert {nodes[idx], nodes[idx + 1]} == {edge.source, edge.target}
                if tr["routing_mechanism"] != "local_router_on_a_stick":
                    assert len(nodes) == len(set(nodes))
