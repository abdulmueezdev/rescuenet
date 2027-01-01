import json

import pytest
from conftest import BASE, headers
from test_contract import validate
from test_network_model import SNAPSHOT_PATH

from rescuenet.labs import SCENARIOS, lesson_trace
from rescuenet.network_model import build_physical_graph

NET = build_physical_graph(json.loads(SNAPSHOT_PATH.read_text()))


def run(lesson, scenario, *failed):
    return lesson_trace(NET, lesson, scenario, frozenset(failed), 17)


@pytest.mark.parametrize(
    ("lesson", "scenario"), [(k, v) for k, values in SCENARIOS.items() for v in values]
)
def test_lesson_contract(lesson, scenario):
    result = run(lesson, scenario)
    assert result == run(lesson, scenario)
    validate({"$ref": "#/components/schemas/LessonResult"}, result)
    assert result["topology_revision"] == 17
    assert len(json.dumps(result)) < 32000
    for i, s in enumerate(result["steps"], 1):
        assert s["id"] == f"{lesson}-{i:02}"
        assert set(s["nodes"]) <= NET.packet_nodes
        assert len(s["nodes"]) == len(s["links"]) + 1
        for a, b, lid in zip(s["nodes"][:-1], s["nodes"][1:], s["links"], strict=True):
            assert NET.links[lid].other(a) == b


def test_vlan_and_dora():
    assert [s["packet"]["VLAN"] for s in run("vlan", "cross")["steps"]] == [
        "10",
        "10",
        "11",
        "11",
    ]
    assert len(run("vlan", "same", "link-19")["steps"]) == 2
    assert run("vlan", "cross", "link-19")["outcome"] == "unreachable"
    for client in SCENARIOS["dhcp"]:
        d = run("dhcp", client)
        if client in {"HOp2", "POp2", "PStaff1"}:
            assert d["outcome"] == "disabled" and not d["steps"][0]["links"]
        else:
            assert [s["title"] for s in d["steps"]] == [
                "Discover",
                "Offer",
                "Request",
                "ACK",
            ]
            assert d["steps"][-1]["packet"]["Offer"] == str(
                NET.attachments[client].subnet[11]
            )
    assert run("dhcp", "HStaff1", "link-19")["outcome"] == "unreachable"


def test_application_and_acl():
    web = run("dns-http", "web")["steps"]
    assert [s["title"] for s in web] == [
        "DNS query",
        "DNS answer",
        "SYN",
        "SYN + ACK",
        "ACK",
        "HTTP GET",
        "HTTP response",
    ]
    assert web[0]["packet"]["Destination"] == "192.168.50.10:53"
    assert web[2]["packet"]["Destination"] == "192.168.50.20:80"
    assert run("dns-http", "tcp-dns")["outcome"] == "unsupported"
    assert len(run("dns-http", "web", "link-12")["steps"]) == 1
    assert run("ftp-email", "passive")["outcome"] == "unsupported"
    for lesson in ("ftp-email", "nat-acl"):
        deny = run(lesson, "staff")
        assert deny["outcome"] == "blocked_by_acl"
        assert deny["steps"][-1]["nodes"][-1] == "CentralRouter"
        allow = run(lesson, "operations")["steps"][0]["packet"]
        assert "GigabitEthernet0/1 out · permit" in allow["ACL"]
        assert (
            allow["Transport"] == "TCP" and allow["Destination"] == "192.168.50.30:21"
        )
    assert [
        s["packet"]["Destination"] for s in run("ftp-email", "mail")["steps"][:2]
    ] == ["192.168.50.40:25", "192.168.50.40:110"]


def test_paths_and_translations():
    for site, primary, backup, via in [
        ("hospital", "link-26", "link-33", "PRouter"),
        ("fire", "link-28", "link-34", "RRouter"),
    ]:
        assert run("ospf", site)["route_cost"] == 1
        alt = run("ospf", site, primary)
        assert alt["route_cost"] == 101 and backup in alt["steps"][-1]["links"]
        assert via in alt["logical_route"]
        assert alt["steps"][0]["algorithm"]["tentative_distances"]["CentralRouter"] == 0
        for broken in [(primary, backup), ("link-30",)]:
            result = run("ospf", site, *broken)
            assert (
                result["outcome"] == "unreachable" and not result["steps"][-1]["links"]
            )
    nat = run("nat-acl", "pat")
    assert [m["Inside global"] for m in nat["mappings"]] == [
        "203.0.113.1:40001",
        "203.0.113.1:40002",
    ]
    assert nat["steps"][-1]["nodes"][-1] == "HOp1"
    assert run("nat-acl", "pat", "link-31")["mappings"] == []


def test_lesson_api(start, owner):
    client, session = start()
    url = BASE + "/labs/ospf/trace"
    h = headers(session["csrf_token"])
    h.pop("Idempotency-Key")
    body = {"scenario": "hospital"}
    for bad in [
        headers("bad"),
        headers(session["csrf_token"], origin="https://invalid.example"),
    ]:
        assert client.post(url, json=body, headers=bad).status_code == 403
    assert (
        client.post(BASE + "/labs/unknown/trace", json=body, headers=h).status_code
        == 404
    )
    for invalid in [
        {},
        {"scenario": []},
        {"scenario": "web"},
        {**body, "protocol": "telnet"},
    ]:
        assert client.post(url, json=invalid, headers=h).status_code == 422

    def counters():
        return owner.execute(
            "SELECT version,ordinary_commands,writes,event_seq,sim_time_s,topology_revision FROM demo_sessions WHERE id=%s",
            (session["id"],),
        ).fetchone()

    for i, down in enumerate([True, False]):
        assert (
            client.patch(
                BASE + "/topology/links/link-26",
                json={"disabled": down, "expected_revision": i},
                headers=headers(session["csrf_token"]),
            ).status_code
            == 200
        )
        before = counters()
        data = client.post(url, json=body, headers=h).json["data"]
        assert data["topology_revision"] == i + 1
        assert data["route_cost"] == (101 if down else 1)
        assert data["disabled_links"] == (["link-26"] if down else [])
        assert counters() == before


def test_lesson_keeps_one_revision_during_committed_patch(start, monkeypatch):
    from rescuenet import network

    client, session = start()
    read_links = network._disabled_links
    h = headers(session["csrf_token"])

    def patch_during_read(conn, sid):
        monkeypatch.setattr(network, "_disabled_links", read_links)
        response = client.patch(
            BASE + "/topology/links/link-26",
            headers=h,
            json={"disabled": True, "expected_revision": 0},
        )
        assert response.status_code == 200
        return read_links(conn, sid)

    monkeypatch.setattr(network, "_disabled_links", patch_during_read)
    for rev, cost in enumerate((1, 101)):
        response = client.post(
            BASE + "/labs/ospf/trace", headers=h, json={"scenario": "hospital"}
        )
        data = response.json["data"]
        assert data["topology_revision"] == rev and data["route_cost"] == cost
