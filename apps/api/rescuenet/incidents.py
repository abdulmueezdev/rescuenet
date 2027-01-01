import json
import re
from datetime import UTC, datetime
from uuid import UUID

from flask import Blueprint, request
from psycopg.types.json import Jsonb

from .db import run
from .domain import PRIMARY, SCENARIOS, TERMINAL, classify, generate, transition
from .network_model import (
    DEPARTMENT_ROUTERS,
    REPRESENTATIVE_ORIGIN,
    evaluate_departments,
    trace_packet,
)
from .sessions import (
    REPORT_LIMIT,
    Problem,
    disabled_links,
    ensure_event_capacity,
    invalid,
    limited,
    network_graph,
    scoped,
    seed_value,
)

incidents = Blueprint("incidents", __name__, url_prefix="/api/v1")
MAX_DELIVERY_ATTEMPTS = 5
MAX_TRACE_BYTES = 8192
MAX_ACK_TRACE_BYTES = 4096
DELIVERY_PROXY_PROTOCOL = "icmp"
DELIVERY_PROXY_NOTE = (
    "Modeled ICMP diagnostic reachability proxy for a synthetic notification envelope; "
    "not a real application session or packet."
)
ACK_PROXY_NOTE = (
    "Modeled ICMP diagnostic return-path proxy for a synthetic acknowledgment; "
    "not a real network acknowledgment or packet."
)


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
    status = transition("reported", "classified")
    reports = run(
        conn,
        "SELECT count(*) AS total FROM incidents WHERE session_id=:sid",
        sid=sid,
    ).one()["total"]
    if reports >= REPORT_LIMIT:
        limited()
    ensure_event_capacity(conn, sid, ordinary=2)
    incident = run(
        conn,
        """
       INSERT INTO incidents(session_id,type,site,affected_count,immediate_danger,hazard_active,
           infrastructure_blocked,description,scenario,severity,score,score_breakdown,status,reported_sim_s)
       VALUES (:sid,:type,:site,:affected_count,:immediate_danger,:hazard_active,
           :infrastructure_blocked,:description,:scenario,:severity,:score,:breakdown,:status,:sim)
       RETURNING *""",
        sid=sid,
        scenario=scenario,
        score=classification["score"],
        severity=classification["severity"],
        breakdown=Jsonb(classification["score_breakdown"]),
        status=status,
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
        "status": (
            "reported",
            "classified",
            "dispatching",
            "responding",
            "resolved",
            "cancelled",
        ),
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


def command_body(body, fields):
    if set(body) != set(fields) or type(body.get("expected_version")) is not int:
        invalid("Supply the expected version and documented command fields.")
    if body["expected_version"] < 0:
        invalid("Expected version must be nonnegative.")


def incident_for_update(conn, sid, incident_id):
    row = run(
        conn,
        "SELECT * FROM incidents WHERE session_id=:sid AND id=:id FOR UPDATE",
        sid=sid,
        id=incident_id,
    ).one_or_none()
    if row is None:
        raise Problem(404, "not_found", "Incident not found.")
    return row


def check_version(incident, expected):
    if incident["version"] != expected:
        raise Problem(409, "stale_version", "Refresh the incident before retrying.")


def append_event(conn, session, incident_id, event_type, payload, simulated_s=None):
    seq = run(
        conn,
        "UPDATE demo_sessions SET event_seq=event_seq+1 WHERE id=:sid RETURNING event_seq",
        sid=session["id"],
    ).one()["event_seq"]
    run(
        conn,
        """INSERT INTO events(session_id,incident_id,event_seq,event_type,payload,simulated_s)
           VALUES(:sid,:incident,:seq,:kind,:payload,:sim)""",
        sid=session["id"],
        incident=incident_id,
        seq=seq,
        kind=event_type,
        payload=Jsonb(payload),
        sim=session["sim_time_s"] if simulated_s is None else simulated_s,
    )
    return seq


def lock_pools(conn, sid):
    # Pool definitions stay read-only to the runtime role; advisory locks serialize their usage.
    rows = run(
        conn,
        """SELECT department_id,resource_kind,capacity FROM resource_pools
           WHERE session_id=:sid ORDER BY department_id,resource_kind""",
        sid=sid,
    ).all()
    for row in rows:
        run(
            conn,
            "SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
            key=f"rescuenet-pool:{sid}:{row['department_id']}:{row['resource_kind']}",
        )
    return rows


def allocation_rows(conn, sid, incident_id, active_only=True):
    status = "AND status='active'" if active_only else ""
    return run(
        conn,
        f"""SELECT * FROM allocations WHERE session_id=:sid AND incident_id=:id {status}
            ORDER BY department_id,resource_kind,id FOR UPDATE""",
        sid=sid,
        id=incident_id,
    ).all()


def _check_json_bound(payload, limit):
    if len(json.dumps(payload).encode("utf-8")) > limit:
        raise Problem(500, "trace_too_large", "Serialized trace exceeds storage bound.")


def attempt_delivery(net, disabled, session, notification, now):
    if notification["attempt_count"] >= MAX_DELIVERY_ATTEMPTS:
        raise Problem(
            409,
            "attempt_limit_reached",
            f"Maximum of {MAX_DELIVERY_ATTEMPTS} delivery attempts reached for this notification.",
        )
    department_id = notification["department_id"]
    origin = REPRESENTATIVE_ORIGIN
    destination = DEPARTMENT_ROUTERS[department_id][1]
    trace = trace_packet(
        net,
        origin,
        destination,
        DELIVERY_PROXY_PROTOCOL,
        disabled_links=disabled,
        topology_revision=session["topology_revision"],
    )
    model_outcome = trace["outcome"]
    if model_outcome == "permitted":
        status = "delivered"
        reason = "modeled_route_permitted"
    elif model_outcome == "unreachable":
        status = "unreachable"
        reason = trace["unreachable_reason"] or "no_modeled_route"
    elif model_outcome == "blocked_by_acl":
        status = "blocked"
        reason = trace["acl"]["matched_rule"] or "blocked_by_acl"
    else:
        raise Problem(
            422,
            "unsupported_delivery_model",
            "Modeled network trace returned an unsupported outcome; no delivery was recorded.",
        )

    attempt_number = notification["attempt_count"] + 1
    path_trace = {
        "notification_id": str(notification["id"]),
        "incident_id": str(notification["incident_id"]),
        "department_id": department_id,
        "attempt_number": attempt_number,
        "origin": origin,
        "destination": destination,
        "proxy_protocol": DELIVERY_PROXY_PROTOCOL,
        "proxy_note": DELIVERY_PROXY_NOTE,
        "topology_revision": trace["topology_revision"],
        "outcome": status,
        "model_outcome": model_outcome,
        "reason": reason,
        "logical_path": list(trace["logical_route"]),
        "physical_nodes": list(trace["physical_nodes"]),
        "physical_links": list(trace["physical_links"]),
        "route_cost": trace["route_cost"],
        "cost_breakdown": dict(trace["cost_breakdown"]),
        "path_class": trace["path_class"],
        "uses_backup": bool(trace["uses_backup"]),
        "snapshot_provenance": dict(trace["snapshot_provenance"]),
        "model_provenance": dict(trace["model_provenance"]),
        "simulated_s": session["sim_time_s"],
        "recorded_at": now.isoformat(),
    }
    _check_json_bound(path_trace, MAX_TRACE_BYTES)

    event_payload = {
        "notification_id": str(notification["id"]),
        "department_id": department_id,
        "attempt_number": attempt_number,
        "origin": origin,
        "destination": destination,
        "topology_revision": trace["topology_revision"],
        "outcome": status,
        "reason": reason[:160],
        "logical_path": list(trace["logical_route"]),
        "physical_links": list(trace["physical_links"]),
        "route_cost": trace["route_cost"],
        "path_class": trace["path_class"],
        "uses_backup": bool(trace["uses_backup"]),
        # Preserve the exact modeled route for session-history playback and reports.
        "path_trace": path_trace,
    }
    return {
        "notification": notification,
        "attempt_number": attempt_number,
        "status": status,
        "reason": reason,
        "path_trace": path_trace,
        "event_payload": event_payload,
    }


def allocate(conn, session, incident, notifications, reachable_departments=None):
    sid, incident_id = session["id"], incident["id"]
    pools = lock_pools(conn, sid)
    capacity = {(r["department_id"], r["resource_kind"]): r["capacity"] for r in pools}
    used = {
        (r["department_id"], r["resource_kind"]): r["units"]
        for r in run(
            conn,
            """SELECT department_id,resource_kind,sum(units) AS units FROM allocations
               WHERE session_id=:sid AND status='active'
               GROUP BY department_id,resource_kind""",
            sid=sid,
        ).all()
    }
    existing = allocation_rows(conn, sid, incident_id)
    previous = {(r["department_id"], r["resource_kind"]): r for r in existing}
    plan = []
    for notification in notifications:
        for kind, required in sorted(notification["required_resources"].items()):
            key = (notification["department_id"], kind)
            old = previous.get(key)
            before = old["units"] if old else 0
            outstanding = max(0, required - before)
            new = 0
            reason = None
            if notification["status"] == "acknowledged":
                if (
                    outstanding
                    and reachable_departments is not None
                    and notification["department_id"] not in reachable_departments
                ):
                    reason = "current_network_unreachable"
                else:
                    available = max(0, capacity[key] - used.get(key, 0))
                    new = min(outstanding, available)
                    used[key] = used.get(key, 0) + new
                    if new < outstanding:
                        reason = "insufficient_capacity"
            elif outstanding:
                reason = {
                    "pending": "notification_pending",
                    "delivered": "notification_not_acknowledged",
                    "blocked": "notification_blocked",
                    "unreachable": "notification_unreachable",
                }.get(notification["status"], "notification_not_eligible")
            plan.append(
                {
                    "department_id": notification["department_id"],
                    "resource_kind": kind,
                    "required_units": required,
                    "previously_allocated_units": before,
                    "newly_allocated_units": new,
                    "outstanding_units": outstanding - new,
                    "shortage_reason": reason if outstanding > new else None,
                    "allocation": old,
                }
            )
    return plan


@incidents.post("/incidents/<uuid:incident_id>/dispatch")
@scoped
def dispatch(conn, session, incident_id, body):
    command_body(body, ("expected_version",))
    sid = session["id"]
    incident = incident_for_update(conn, sid, incident_id)
    check_version(incident, body["expected_version"])
    if incident["status"] not in ("classified", "dispatching"):
        raise Problem(
            409,
            "invalid_transition",
            "Only classified or dispatching incidents can be dispatched.",
        )
    notifications = run(
        conn,
        """SELECT * FROM notifications WHERE session_id=:sid AND incident_id=:id
           ORDER BY department_id FOR UPDATE""",
        sid=sid,
        id=incident_id,
    ).all()
    net = network_graph()
    disabled = frozenset(disabled_links(conn, sid))
    topo_rev = session["topology_revision"]
    now = datetime.now(UTC)

    attempts = []
    attempted_by_id = {}
    for notification in notifications:
        if notification["status"] == "pending":
            attempt = attempt_delivery(net, disabled, session, notification, now)
            attempts.append(attempt)
            attempted_by_id[notification["id"]] = attempt

    effective = [
        {**n, "status": attempted_by_id[n["id"]]["status"]}
        if n["id"] in attempted_by_id
        else n
        for n in notifications
    ]
    reach = evaluate_departments(net, disabled, topo_rev)
    reachable = {d for d, info in reach.items() if info["endpoint_reachable"]}
    plan = allocate(conn, session, incident, effective, reachable)
    additions = [p for p in plan if p["newly_allocated_units"]]
    ensure_event_capacity(conn, sid, ordinary=1 + len(attempts) + len(additions))

    target = "dispatching"
    try:
        if incident["status"] == "classified":
            target = transition(incident["status"], target)
    except ValueError as exc:
        raise Problem(409, "invalid_transition", str(exc)) from None
    version = incident["version"] + 1
    run(
        conn,
        """UPDATE incidents SET status=:status,version=:version,updated_at=:now
           WHERE session_id=:sid AND id=:id""",
        sid=sid,
        id=incident_id,
        status=target,
        version=version,
        now=now,
    )
    append_event(
        conn,
        session,
        incident_id,
        "incident_dispatching"
        if incident["status"] == "classified"
        else "dispatch_evaluated",
        {"status": target, "version": version, "topology_revision": topo_rev},
    )
    delivery_summaries = []
    for attempt in attempts:
        n = attempt["notification"]
        run(
            conn,
            """UPDATE notifications
               SET status=:status,attempt_count=:attempt,path_trace=:trace,updated_at=:now
               WHERE id=:id AND session_id=:sid AND incident_id=:incident""",
            status=attempt["status"],
            attempt=attempt["attempt_number"],
            trace=Jsonb(attempt["path_trace"]),
            now=now,
            id=n["id"],
            sid=sid,
            incident=incident_id,
        )
        append_event(
            conn,
            session,
            incident_id,
            "notification_delivery_attempted",
            attempt["event_payload"],
        )
        delivery_summaries.append(
            {
                "notification_id": str(n["id"]),
                "department_id": n["department_id"],
                "attempt_number": attempt["attempt_number"],
                "status": attempt["status"],
                "reason": attempt["reason"],
                "topology_revision": topo_rev,
                "route_cost": attempt["path_trace"]["route_cost"],
                "uses_backup": attempt["path_trace"]["uses_backup"],
                "path_trace": attempt["path_trace"],
            }
        )
    for item in additions:
        old = item.pop("allocation")
        if old:
            row = run(
                conn,
                """UPDATE allocations SET units=units+:units
                   WHERE id=:id AND session_id=:sid AND incident_id=:incident
                     AND status='active'
                   RETURNING id""",
                id=old["id"],
                sid=sid,
                incident=incident_id,
                units=item["newly_allocated_units"],
            ).one()
        else:
            row = run(
                conn,
                """INSERT INTO allocations(session_id,incident_id,department_id,resource_kind,units,status)
                   VALUES(:sid,:incident,:department,:kind,:units,'active') RETURNING id""",
                sid=sid,
                incident=incident_id,
                department=item["department_id"],
                kind=item["resource_kind"],
                units=item["newly_allocated_units"],
            ).one()
        append_event(
            conn,
            session,
            incident_id,
            "allocation_created",
            {
                "allocation_id": str(row["id"]),
                "department_id": item["department_id"],
                "resource_kind": item["resource_kind"],
                "units": item["newly_allocated_units"],
            },
        )
    return {
        "id": str(incident_id),
        "status": target,
        "version": version,
        "topology_revision": topo_rev,
        "delivery_attempts": delivery_summaries,
        "resources": [
            {k: v for k, v in item.items() if k != "allocation"} for item in plan
        ],
    }, 200


@incidents.post(
    "/incidents/<uuid:incident_id>/notifications/<uuid:notification_id>/retry"
)
@scoped
def retry_notification(conn, session, incident_id, notification_id, body):
    command_body(body, ("expected_version",))
    sid = session["id"]
    incident = incident_for_update(conn, sid, incident_id)
    check_version(incident, body["expected_version"])
    if incident["status"] in TERMINAL or incident["status"] != "dispatching":
        raise Problem(
            409,
            "invalid_transition",
            "Only nonterminal dispatching incidents can retry notification delivery.",
        )
    notification = run(
        conn,
        """SELECT * FROM notifications WHERE session_id=:sid AND incident_id=:incident
           AND id=:notification FOR UPDATE""",
        sid=sid,
        incident=incident_id,
        notification=notification_id,
    ).one_or_none()
    if notification is None:
        raise Problem(404, "not_found", "Notification not found.")
    if notification["status"] not in ("blocked", "unreachable"):
        raise Problem(
            409,
            "notification_not_retryable",
            "Only blocked or unreachable notifications can be retried.",
        )
    net = network_graph()
    disabled = frozenset(disabled_links(conn, sid))
    topo_rev = session["topology_revision"]
    now = datetime.now(UTC)
    attempt = attempt_delivery(net, disabled, session, notification, now)
    ensure_event_capacity(conn, sid, ordinary=1)
    version = incident["version"] + 1
    run(
        conn,
        """UPDATE notifications
           SET status=:status,attempt_count=:attempt,path_trace=:trace,updated_at=:now
           WHERE id=:id AND session_id=:sid AND incident_id=:incident""",
        status=attempt["status"],
        attempt=attempt["attempt_number"],
        trace=Jsonb(attempt["path_trace"]),
        now=now,
        id=notification_id,
        sid=sid,
        incident=incident_id,
    )
    run(
        conn,
        "UPDATE incidents SET version=:version,updated_at=:now WHERE session_id=:sid AND id=:id",
        sid=sid,
        id=incident_id,
        version=version,
        now=now,
    )
    event_seq = append_event(
        conn,
        session,
        incident_id,
        "notification_delivery_attempted",
        attempt["event_payload"],
    )
    return {
        "id": str(notification_id),
        "incident_id": str(incident_id),
        "department_id": notification["department_id"],
        "status": attempt["status"],
        "attempt_count": attempt["attempt_number"],
        "max_attempts": MAX_DELIVERY_ATTEMPTS,
        "incident_version": version,
        "topology_revision": topo_rev,
        "reason": attempt["reason"],
        "path_trace": attempt["path_trace"],
        "event_seq": event_seq,
    }, 200


@incidents.post(
    "/incidents/<uuid:incident_id>/notifications/<uuid:notification_id>/ack"
)
@scoped
def acknowledge(conn, session, incident_id, notification_id, body):
    command_body(body, ("expected_version",))
    sid = session["id"]
    incident = incident_for_update(conn, sid, incident_id)
    check_version(incident, body["expected_version"])
    if incident["status"] in TERMINAL:
        raise Problem(
            409, "invalid_transition", "Terminal incidents cannot be changed."
        )
    notification = run(
        conn,
        """SELECT * FROM notifications WHERE session_id=:sid AND incident_id=:incident
           AND id=:notification FOR UPDATE""",
        sid=sid,
        incident=incident_id,
        notification=notification_id,
    ).one_or_none()
    if notification is None:
        raise Problem(404, "not_found", "Notification not found.")
    if notification["status"] != "delivered":
        raise Problem(
            409,
            "notification_not_delivered",
            "Only a delivered notification can be acknowledged.",
        )

    net = network_graph()
    disabled = frozenset(disabled_links(conn, sid))
    topo_rev = session["topology_revision"]
    department_id = notification["department_id"]
    origin = DEPARTMENT_ROUTERS[department_id][1]
    destination = REPRESENTATIVE_ORIGIN
    ret = trace_packet(
        net,
        origin,
        destination,
        DELIVERY_PROXY_PROTOCOL,
        disabled_links=disabled,
        topology_revision=topo_rev,
    )
    if ret["outcome"] == "unsupported":
        raise Problem(
            422,
            "unsupported_delivery_model",
            "Modeled acknowledgment return trace returned an unsupported outcome.",
        )
    if ret["outcome"] != "permitted":
        raise Problem(
            409,
            "ack_return_path_unavailable",
            "Modeled acknowledgment return path from department endpoint to HTTP is unavailable; restore connectivity and retry.",
        )

    now = datetime.now(UTC)
    ack_trace = {
        "origin": origin,
        "destination": destination,
        "proxy_protocol": DELIVERY_PROXY_PROTOCOL,
        "proxy_note": ACK_PROXY_NOTE,
        "topology_revision": topo_rev,
        "outcome": ret["outcome"],
        "logical_path": list(ret["logical_route"]),
        "physical_nodes": list(ret["physical_nodes"]),
        "physical_links": list(ret["physical_links"]),
        "route_cost": ret["route_cost"],
        "path_class": ret["path_class"],
        "uses_backup": bool(ret["uses_backup"]),
        "simulated_s": session["sim_time_s"],
        "recorded_at": now.isoformat(),
    }
    _check_json_bound(ack_trace, MAX_ACK_TRACE_BYTES)

    ensure_event_capacity(conn, sid, ordinary=1)
    version = incident["version"] + 1
    run(
        conn,
        """UPDATE notifications SET status='acknowledged',ack_trace=:ack_trace,updated_at=:now
           WHERE id=:id AND session_id=:sid AND incident_id=:incident""",
        ack_trace=Jsonb(ack_trace),
        now=now,
        id=notification_id,
        sid=sid,
        incident=incident_id,
    )
    run(
        conn,
        "UPDATE incidents SET version=:version,updated_at=:now WHERE session_id=:sid AND id=:id",
        sid=sid,
        id=incident_id,
        version=version,
        now=now,
    )
    append_event(
        conn,
        session,
        incident_id,
        "notification_acknowledged",
        {
            "notification_id": str(notification_id),
            "department_id": department_id,
            "version": version,
            "topology_revision": topo_rev,
            "physical_links": list(ret["physical_links"]),
            "route_cost": ret["route_cost"],
            "uses_backup": bool(ret["uses_backup"]),
            # Keep the return path as recorded evidence; the notification row is mutable.
            "ack_trace": ack_trace,
        },
    )
    return {
        "id": str(notification_id),
        "incident_id": str(incident_id),
        "status": "acknowledged",
        "incident_version": version,
        "topology_revision": topo_rev,
        "ack_trace": ack_trace,
    }, 200


def responding_ready(conn, sid, incident_id, notifications):
    if not notifications or any(n["status"] != "acknowledged" for n in notifications):
        return False
    allocations = allocation_rows(conn, sid, incident_id)
    actual = {(a["department_id"], a["resource_kind"]): a["units"] for a in allocations}
    return all(
        actual.get((n["department_id"], kind), 0) >= units
        for n in notifications
        for kind, units in n["required_resources"].items()
    )


@incidents.post("/incidents/<uuid:incident_id>/transition")
@scoped(emergency=lambda body: body.get("target") in TERMINAL)
def change_state(conn, session, incident_id, body):
    command_body(body, ("expected_version", "target"))
    target = body["target"]
    if not isinstance(target, str):
        invalid("Target must be a lifecycle state.")
    if target in ("classified", "dispatching"):
        raise Problem(
            409,
            "invalid_transition",
            "Use incident reporting or dispatch for this state.",
        )
    incident = incident_for_update(conn, session["id"], incident_id)
    check_version(incident, body["expected_version"])
    notifications = run(
        conn,
        """SELECT * FROM notifications WHERE session_id=:sid AND incident_id=:id
           ORDER BY department_id FOR UPDATE""",
        sid=session["id"],
        id=incident_id,
    ).all()
    ready = target == "responding" and responding_ready(
        conn, session["id"], incident_id, notifications
    )
    try:
        next_state = transition(incident["status"], target, ready=ready)
    except ValueError as exc:
        raise Problem(409, "invalid_transition", str(exc)) from None
    released = []
    if next_state in TERMINAL:
        lock_pools(conn, session["id"])
        released = allocation_rows(conn, session["id"], incident_id)
        ensure_event_capacity(conn, session["id"], recovery=1 + len(released))
        for allocation in released:
            run(
                conn,
                """UPDATE allocations SET status='released',released_at=now()
                   WHERE id=:id AND session_id=:sid AND incident_id=:incident
                     AND status='active' RETURNING id""",
                id=allocation["id"],
                sid=session["id"],
                incident=incident_id,
            ).one()
            append_event(
                conn,
                session,
                incident_id,
                "allocation_released",
                {
                    "allocation_id": str(allocation["id"]),
                    "department_id": allocation["department_id"],
                    "resource_kind": allocation["resource_kind"],
                    "units": allocation["units"],
                },
            )
    ensure_event_capacity(
        conn,
        session["id"],
        ordinary=1 if next_state == "responding" else 0,
        recovery=1 if next_state in TERMINAL else 0,
    )
    version = incident["version"] + 1
    run(
        conn,
        """UPDATE incidents SET status=:status,version=:version,updated_at=now(),
             responded_sim_s=:responded,resolved_sim_s=:resolved
           WHERE session_id=:sid AND id=:id""",
        sid=session["id"],
        id=incident_id,
        status=next_state,
        version=version,
        responded=session["sim_time_s"]
        if next_state == "responding"
        else incident["responded_sim_s"],
        resolved=session["sim_time_s"]
        if next_state == "resolved"
        else incident["resolved_sim_s"],
    )
    append_event(
        conn,
        session,
        incident_id,
        f"incident_{next_state}",
        {
            "status": next_state,
            "version": version,
            "released_allocations": len(released),
        },
    )
    row = run(
        conn,
        "SELECT * FROM incidents WHERE session_id=:sid AND id=:id",
        sid=session["id"],
        id=incident_id,
    ).one()
    return detail(conn, session["id"], row), 200


@incidents.post("/simulation/step")
@scoped
def step(conn, session, body):
    command_body(body, ("expected_version", "seconds"))
    if body["expected_version"] != session["version"]:
        raise Problem(
            409, "stale_version", "Refresh the session before advancing time."
        )
    seconds = body["seconds"]
    if type(seconds) is not int or not 1 <= seconds <= 60:
        invalid("Seconds must be an integer from 1 to 60.")
    ensure_event_capacity(conn, session["id"], ordinary=1)
    row = run(
        conn,
        "UPDATE demo_sessions SET sim_time_s=sim_time_s+:seconds WHERE id=:sid RETURNING *",
        sid=session["id"],
        seconds=seconds,
    ).one()
    event_seq = append_event(
        conn,
        session,
        None,
        "simulation_advanced",
        {"seconds": seconds, "sim_time_s": row["sim_time_s"]},
        simulated_s=row["sim_time_s"],
    )
    return {
        "version": row["version"],
        "sim_time_s": row["sim_time_s"],
        "event_seq": event_seq,
    }, 200
