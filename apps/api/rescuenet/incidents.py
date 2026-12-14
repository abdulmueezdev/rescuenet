import re
from datetime import datetime
from uuid import UUID

from flask import Blueprint, request
from psycopg.types.json import Jsonb

from .db import run
from .domain import PRIMARY, SCENARIOS, classify, generate
from .sessions import (
    EVENT_LIMIT,
    REPORT_LIMIT,
    Problem,
    invalid,
    limited,
    scoped,
    seed_value,
)

incidents = Blueprint("incidents", __name__, url_prefix="/api/v1")


def dto(row):
    result = dict(row)
    result.pop("session_id", None)
    for key, value in result.items():
        if isinstance(value, UUID):
            result[key] = str(value)
        elif isinstance(value, datetime):
            result[key] = value.isoformat()
    return result


def detail(conn, sid, incident):
    params = {"sid": sid, "id": incident["id"]}
    result = dto(incident)
    for table, key, order in (
        ("notifications", "notifications", "department_id"),
        ("events", "timeline", "event_seq"),
        ("allocations", "allocations", "id"),
    ):
        rows = run(
            conn,
            f"SELECT * FROM {table} WHERE session_id=:sid AND incident_id=:id ORDER BY {order}",
            **params,
        )
        result[key] = [dto(row) for row in rows]
    return result


def report(conn, session, data, scenario=None):
    try:
        classification = classify(data)
    except ValueError as exc:
        if isinstance(exc, UnicodeError):
            invalid()
        invalid(str(exc))
    sid = session["id"]
    counts = run(
        conn,
        """SELECT (SELECT count(*) FROM incidents WHERE session_id=:sid) AS reports,
                       (SELECT count(*) FROM events WHERE session_id=:sid) AS events""",
        sid=sid,
    ).one()
    if counts["reports"] >= REPORT_LIMIT or counts["events"] + 2 > EVENT_LIMIT:
        limited()
    incident = run(
        conn,
        """
       INSERT INTO incidents(session_id,type,site,affected_count,immediate_danger,hazard_active,
           infrastructure_blocked,description,scenario,severity,score,score_breakdown,status,reported_sim_s)
       VALUES (:sid,:type,:site,:affected_count,:immediate_danger,:hazard_active,
           :infrastructure_blocked,:description,:scenario,:severity,:score,:breakdown,'classified',:sim)
       RETURNING *""",
        sid=sid,
        scenario=scenario,
        score=classification["score"],
        severity=classification["severity"],
        breakdown=Jsonb(classification["score_breakdown"]),
        sim=session["sim_time_s"],
        **{"description": None, **data},
    ).one()
    for department, units in classification["demands"].items():
        run(
            conn,
            """INSERT INTO notifications(session_id,incident_id,department_id,required_resources)
                 VALUES (:sid,:incident,:department,:units)""",
            sid=sid,
            incident=incident["id"],
            department=department,
            units=Jsonb(units),
        )
    seq = run(
        conn,
        """UPDATE demo_sessions SET event_seq=event_seq+2,generated=generated+:generated
         WHERE id=:sid RETURNING event_seq""",
        sid=sid,
        generated=int(scenario is not None),
    ).one()["event_seq"]
    run(
        conn,
        """INSERT INTO events(session_id,incident_id,event_seq,event_type,payload,simulated_s)
       VALUES (:sid,:id,:first,'reported',:reported,:sim),(:sid,:id,:last,'classified',:classified,:sim)""",
        sid=sid,
        id=incident["id"],
        first=seq - 1,
        last=seq,
        sim=session["sim_time_s"],
        reported=Jsonb(
            {"type": data["type"], "site": data["site"], "scenario": scenario}
        ),
        classified=Jsonb(classification),
    )
    return detail(conn, sid, incident), 201


@incidents.post("/incidents")
@scoped
def create(conn, session, body):
    return report(conn, session, body)


@incidents.post("/incidents/generate")
@scoped
def generated(conn, session, body):
    if body.keys() - {"scenario", "seed"} or len(body) > 1:
        invalid("Use one scenario or one seed.")
    if "scenario" in body and (
        not isinstance(body["scenario"], str) or body["scenario"] not in SCENARIOS
    ):
        invalid("Unknown scenario.")
    seed = seed_value(body.get("seed", session["seed"]))
    name, data = generate(
        seed, 0 if "seed" in body else session["generated"], body.get("scenario")
    )
    return report(conn, session, data, name)


@incidents.get("/incidents/<uuid:incident_id>")
@scoped
def by_id(conn, session, incident_id):
    row = run(
        conn,
        "SELECT * FROM incidents WHERE session_id=:sid AND id=:id",
        sid=session["id"],
        id=incident_id,
    ).one_or_none()
    if not row:
        raise Problem(404, "not_found", "Incident not found.")
    return detail(conn, session["id"], row)


def bad_query():
    raise Problem(400, "invalid_query", "Invalid filter, cursor or page limit.")


def page_size(maximum, filters=()):
    args = request.args
    if any(
        k not in ("cursor", "limit", *filters) or len(args.getlist(k)) != 1
        for k in args
    ):
        bad_query()
    raw = args.get("limit", "20")
    if not re.fullmatch("[1-9][0-9]{0,2}", raw) or int(raw) > maximum:
        bad_query()
    return int(raw)


def page(rows, limit, key):
    return {
        "items": [dto(row) for row in rows[:limit]],
        "next_cursor": str(rows[limit - 1][key]) if len(rows) > limit else None,
    }


@incidents.get("/incidents")
@scoped
def listing(conn, session):
    filters = {
        "type": PRIMARY,
        "severity": ("low", "medium", "high", "critical"),
        "status": ("classified",),
    }
    limit = page_size(50, filters)
    params = {"sid": session["id"], "size": limit + 1}
    clauses = ["session_id=:sid"]
    for key, allowed in filters.items():
        if key in request.args:
            if request.args[key] not in allowed:
                bad_query()
            params[key] = request.args[key]
            clauses.append(f"{key}=:{key}")
    if "cursor" in request.args:
        try:
            cursor = UUID(request.args["cursor"])
        except ValueError:
            bad_query()
        row = run(
            conn,
            "SELECT created_at FROM incidents WHERE session_id=:sid AND id=:id",
            sid=session["id"],
            id=cursor,
        ).one_or_none()
        if not row:
            bad_query()
        clauses.append("(created_at,id)<(:created,:cursor)")
        params.update(created=row["created_at"], cursor=cursor)
    rows = run(
        conn,
        "SELECT * FROM incidents WHERE "
        + " AND ".join(clauses)
        + " ORDER BY created_at DESC,id DESC LIMIT :size",
        **params,
    ).all()
    return page(rows, limit, "id")


@incidents.get("/events")
@scoped
def events(conn, session):
    limit = page_size(100)
    cursor = request.args.get("cursor", "0")
    if not re.fullmatch("[0-9]{1,18}", cursor) or int(cursor) > session["event_seq"]:
        bad_query()
    rows = run(
        conn,
        """SELECT * FROM events WHERE session_id=:sid AND event_seq>:cursor
              ORDER BY event_seq LIMIT :size""",
        sid=session["id"],
        cursor=int(cursor),
        size=limit + 1,
    ).all()
    return page(rows, limit, "event_seq")
