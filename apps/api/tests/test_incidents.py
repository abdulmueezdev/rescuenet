from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import psycopg
import pytest
from conftest import BASE, headers

from rescuenet import create_app
from rescuenet.domain import generate

REPORT = generate(0, 0, "fire_multi")[1]
URL = BASE + "/incidents"


def send(client, session, body=REPORT, key=None, path=URL):
    return client.post(path, json=body, headers=headers(session["csrf_token"], key))


def test_persisted_command_and_restart(start, app, owner):
    client, s = start()
    response = send(client, s)
    assert response.status_code == 201, response.json
    row = response.json["data"]
    assert (row["score"], row["severity"], row["status"]) == (
        9,
        "critical",
        "classified",
    )
    assert row["allocations"] == []
    assert {
        n["department_id"]: n["required_resources"] for n in row["notifications"]
    } == {
        "hospital": {"ambulance": 1},
        "rescue": {"rescue_team": 1},
        "fire": {"fire_engine": 2},
    }
    assert all(
        n["status"] == "pending" and n["attempt_count"] == 0 and n["path_trace"] is None
        for n in row["notifications"]
    )
    assert [(e["event_seq"], e["event_type"]) for e in row["timeline"]] == [
        (1, "reported"),
        (2, "classified"),
    ]
    assert row["timeline"][1]["payload"]["score_breakdown"] == row["score_breakdown"]
    second = create_app()
    second.config.update(DATABASE_URL=app.config["DATABASE_URL"])
    fresh = second.test_client()
    fresh.set_cookie(
        "rescuenet", client.get_cookie("rescuenet", path=BASE).value, path=BASE
    )
    assert fresh.get(URL + "/" + row["id"]).json["data"] == row
    assert owner.execute(
        "SELECT count(*) FROM allocations WHERE session_id=%s", (s["id"],)
    ).fetchone() == (0,)


def test_ownership_reset_and_constraints(start, owner):
    a, sa = start()
    b, sb = start()
    one = send(a, sa, key="one").json["data"]
    two = send(b, sb, key="one").json["data"]
    assert a.get(URL + "/" + two["id"]).status_code == 404
    assert a.get(URL + "?cursor=" + two["id"]).status_code == 400
    assert b.get(URL).json["data"]["items"][0]["id"] == two["id"]
    assert (
        send(
            a,
            sa,
            {"expected_version": 1, "session_id": sb["id"]},
            path=BASE + "/session/reset",
        ).status_code
        == 422
    )
    assert (
        send(a, sb, {"expected_version": 1}, path=BASE + "/session/reset").status_code
        == 403
    )
    for statement in (
        "INSERT INTO notifications(session_id,incident_id,department_id,required_resources) VALUES (%s,%s,'police','{}')",
        "INSERT INTO allocations(session_id,incident_id,department_id,resource_kind,units,status) VALUES (%s,%s,'fire','fire_engine',1,'active')",
        "INSERT INTO events(session_id,incident_id,event_seq,event_type,payload,simulated_s) VALUES (%s,%s,3,'reported','{}',0)",
    ):
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            owner.execute(statement, (sa["id"], two["id"]))
    with pytest.raises(psycopg.errors.CheckViolation):
        owner.execute(
            "INSERT INTO allocations(session_id,incident_id,department_id,resource_kind,units,status) VALUES (%s,%s,'fire','fire_engine',0,'active')",
            (sa["id"], one["id"]),
        )
    assert (
        send(a, sa, {"expected_version": 1}, path=BASE + "/session/reset").status_code
        == 200
    )
    assert a.get(URL + "/" + one["id"]).status_code == 404
    assert a.get(BASE + "/events").json["data"]["items"] == []
    assert send(a, sa, key="one").status_code == 409
    assert b.get(URL + "/" + two["id"]).json["data"] == two
    assert b.get(BASE + "/session").json["data"]["version"] == 1


def test_concurrent_retries(app, start, owner):
    original, session = start()
    cookie = original.get_cookie("rescuenet", path=BASE)
    barrier = Barrier(6)

    def post(_):
        client = app.test_client()
        client.set_cookie("rescuenet", cookie.value, path=BASE)
        barrier.wait(timeout=10)
        response = send(client, session, key="same")
        assert response.status_code == 201
        return response.json["data"]

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(post, range(6)))
    assert results == [results[0]] * 6
    assert (
        send(original, session, REPORT | {"site": "rescue"}, "same").status_code == 409
    )
    assert (
        send(original, session, dict(reversed(list(REPORT.items()))), "same").json[
            "data"
        ]
        == results[0]
    )
    for table, count in (
        ("incidents", 1),
        ("events", 2),
        ("notifications", 3),
        ("idempotency_keys", 2),
    ):
        assert owner.execute(
            f"SELECT count(*) FROM {table} WHERE session_id=%s", (session["id"],)
        ).fetchone() == (count,)


def test_late_failure_rolls_back(start, monkeypatch, owner):
    client, s = start()

    def fail(*args):
        raise psycopg.OperationalError("private message")

    with monkeypatch.context() as patch:
        patch.setattr("rescuenet.sessions.remember", fail)
        result = send(client, s, key="retry")
    assert result.status_code == 503 and b"private message" not in result.data
    assert client.get(BASE + "/session").json["data"] == s
    for table in ("incidents", "notifications", "events"):
        assert owner.execute(
            f"SELECT count(*) FROM {table} WHERE session_id=%s", (s["id"],)
        ).fetchone() == (0,)
    assert send(client, s, key="retry").json["data"]["timeline"][0]["event_seq"] == 1


def test_generation_replay_after_reset(start):
    c, s = start()

    def series():
        rows = [
            send(c, s, body, path=URL + "/generate").json["data"]
            for body in ({}, {}, {"seed": 3}, {"scenario": "disaster_critical"})
        ]
        assert rows[-1]["severity"] == "critical"
        return [
            (row["scenario"], row["score"], row["timeline"][1]["payload"])
            for row in rows
        ]

    before = series()
    assert (
        send(c, s, {"expected_version": 4}, path=BASE + "/session/reset").status_code
        == 200
    )
    assert series() == before


def test_pagination_and_limits(start, owner):
    c, s = start()
    rows = [send(c, s, REPORT | {"affected_count": n}).json["data"] for n in (0, 1, 5)]
    first = c.get(URL + "?limit=2&type=fire&status=classified").json["data"]
    assert [i["id"] for i in first["items"]] == [r["id"] for r in rows[2:0:-1]]
    last = c.get(URL + "?cursor=" + first["next_cursor"]).json["data"]
    assert last["next_cursor"] is None and last["items"][0]["id"] == rows[0]["id"]
    assert c.get(URL + "?severity=low").json["data"]["items"] == []
    assert c.get(BASE + "/events?limit=2").json["data"]["next_cursor"] == "2"
    assert [
        e["event_seq"] for e in c.get(BASE + "/events?cursor=2").json["data"]["items"]
    ] == [3, 4, 5, 6]
    for path in (
        "incidents?limit=51",
        "incidents?type=bad",
        "incidents?cursor=bad",
        "incidents?status=a&status=b",
        "events?limit=101",
        "events?cursor=-1",
        "events?extra=x",
    ):
        assert c.get(BASE + "/" + path).status_code == 400
    owner.execute(
        "UPDATE demo_sessions SET writes=120,window_start=now() WHERE id=%s", (s["id"],)
    )
    assert send(c, s).status_code == 429


def test_validation_and_quota(start):
    c, s = start()
    for body in (
        True,
        [],
        {},
        REPORT | {"affected_count": False},
        REPORT | {"description": "\ud800"},
    ):
        assert send(c, s, body).status_code == 422
    for body in (
        {"scenario": "other"},
        {"seed": True},
        {"seed": 3, "scenario": "medical_small"},
    ):
        assert send(c, s, body, path=URL + "/generate").status_code == 422
    h = headers(s["csrf_token"])
    assert c.post(URL, headers=h, data="bad").status_code == 415
    assert (
        c.post(URL, headers=h, data="{", content_type="application/json").status_code
        == 400
    )
    assert c.post(URL, headers=h, json={"x": "a" * 5000}).status_code == 413
    h.pop("Idempotency-Key")
    assert c.post(URL, headers=h, json=REPORT).status_code == 400
    for _ in range(99):
        assert send(c, s).status_code == 201
    assert send(c, s, key="original").status_code == 201
    assert send(c, s).status_code == 429
    assert send(c, s, key="original").status_code == 201
    assert c.get(URL + "/" + str(uuid4())).status_code == 404
