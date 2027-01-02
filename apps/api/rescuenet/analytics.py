import re
from datetime import UTC, datetime

from flask import Blueprint, request

from .db import run
from .domain import PRIMARY, STATES
from .sessions import Problem, department_states, scoped

analytics = Blueprint("analytics", __name__, url_prefix="/api/v1")
ALLOWED_FILTERS = ("from", "to", "type", "status")
UTC_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$"
)


def _bad_analytics_query():
    raise Problem(400, "invalid_query", "Invalid analytics filter parameters.")


def _parse_utc_timestamp(raw):
    if not isinstance(raw, str) or not UTC_RFC3339_RE.fullmatch(raw):
        _bad_analytics_query()
    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError:
        _bad_analytics_query()
    if parsed.tzinfo is None or parsed.utcoffset().total_seconds() != 0:
        _bad_analytics_query()
    return parsed


def _int_or_none(value):
    return value if isinstance(value, int) and not isinstance(value, bool) else None


def _str_or_none(value):
    return value if isinstance(value, str) else None


def _communication_item(row):
    payload = row["payload"] if isinstance(row["payload"], dict) else {}
    is_ack = row["event_type"] == "notification_acknowledged"
    trace_raw = payload.get("ack_trace" if is_ack else "path_trace")
    trace = trace_raw if isinstance(trace_raw, dict) else {}
    path_class_raw = trace.get("path_class") or payload.get("path_class")
    path_class = (
        path_class_raw
        if path_class_raw in ("primary", "backup", "local", "none")
        else None
    )
    route_cost = _int_or_none(
        trace.get("route_cost") if "route_cost" in trace else payload.get("route_cost")
    )
    topology_revision = _int_or_none(
        trace.get("topology_revision")
        if "topology_revision" in trace
        else payload.get("topology_revision")
    )
    outcome_raw = (
        "acknowledged" if is_ack else (payload.get("outcome") or trace.get("outcome"))
    )
    outcome = (
        outcome_raw
        if outcome_raw in ("delivered", "unreachable", "blocked", "acknowledged")
        else "unknown"
    )
    return {
        "event_seq": row["event_seq"],
        "incident_id": str(row["incident_id"]),
        "incident_type": row["incident_type"],
        "incident_site": row["incident_site"],
        "incident_location": row["incident_location"],
        "incident_description": row["incident_description"],
        "notification_id": _str_or_none(payload.get("notification_id")),
        "direction": "acknowledgment" if is_ack else "delivery",
        "department_id": _str_or_none(payload.get("department_id"))
        or _str_or_none(trace.get("department_id"))
        or row["incident_site"],
        "attempt_number": None
        if is_ack
        else _int_or_none(payload.get("attempt_number")),
        "outcome": outcome,
        "origin": _str_or_none(trace.get("origin"))
        or _str_or_none(payload.get("origin")),
        "destination": _str_or_none(trace.get("destination"))
        or _str_or_none(payload.get("destination")),
        "path_class": path_class,
        "route_cost": route_cost,
        "topology_revision": topology_revision,
        "simulated_s": row["simulated_s"],
        "recorded_at": row["created_at"].isoformat(),
    }


@analytics.get("/analytics")
@scoped
def get_analytics(conn, session):
    args = request.args
    if any(k not in ALLOWED_FILTERS or len(args.getlist(k)) != 1 for k in args):
        _bad_analytics_query()

    clauses = ["i.session_id=:sid"]
    params = {"sid": session["id"]}

    from_dt = None
    to_dt = None
    if "from" in args:
        from_dt = _parse_utc_timestamp(args["from"])
        clauses.append("i.created_at>=:from_ts")
        params["from_ts"] = from_dt
    if "to" in args:
        to_dt = _parse_utc_timestamp(args["to"])
        clauses.append("i.created_at<:to_ts")
        params["to_ts"] = to_dt
    if from_dt is not None and to_dt is not None and from_dt > to_dt:
        _bad_analytics_query()

    inc_type = args.get("type")
    if inc_type is not None:
        if inc_type not in PRIMARY:
            _bad_analytics_query()
        clauses.append("i.type=:inc_type")
        params["inc_type"] = inc_type

    inc_status = args.get("status")
    if inc_status is not None:
        if inc_status not in STATES:
            _bad_analytics_query()
        clauses.append("i.status=:inc_status")
        params["inc_status"] = inc_status

    where_sql = " AND ".join(clauses)

    inc_row = run(
        conn,
        f"""SELECT
           count(*) AS total,
           count(*) FILTER (WHERE i.status='reported') AS reported_count,
           count(*) FILTER (WHERE i.status='classified') AS classified_count,
           count(*) FILTER (WHERE i.status='dispatching') AS dispatching_count,
           count(*) FILTER (WHERE i.status='responding') AS responding_count,
           count(*) FILTER (WHERE i.status='resolved') AS resolved_count,
           count(*) FILTER (WHERE i.status='cancelled') AS cancelled_count,
           count(*) FILTER (WHERE i.severity='low') AS low_count,
           count(*) FILTER (WHERE i.severity='medium') AS medium_count,
           count(*) FILTER (WHERE i.severity='high') AS high_count,
           count(*) FILTER (WHERE i.severity='critical') AS critical_count,
           count(*) FILTER (WHERE i.type='medical') AS medical_count,
           count(*) FILTER (WHERE i.type='fire') AS fire_count,
           count(*) FILTER (WHERE i.type='security') AS security_count,
           count(*) FILTER (WHERE i.type='disaster') AS disaster_count,
           count(*) FILTER (WHERE i.responded_sim_s IS NOT NULL) AS resp_included,
           count(*) FILTER (WHERE i.responded_sim_s IS NULL) AS resp_excluded,
           avg(i.responded_sim_s - i.reported_sim_s)
             FILTER (WHERE i.responded_sim_s IS NOT NULL) AS avg_resp_sim_s
         FROM incidents i
         WHERE {where_sql}""",
        **params,
    ).one()

    notif_row = run(
        conn,
        f"""SELECT
           count(*) AS total,
           count(*) FILTER (WHERE n.status='pending') AS pending_count,
           count(*) FILTER (WHERE n.status='delivered') AS delivered_count,
           count(*) FILTER (WHERE n.status='blocked') AS blocked_count,
           count(*) FILTER (WHERE n.status='unreachable') AS unreachable_count,
           count(*) FILTER (WHERE n.status='acknowledged') AS acknowledged_count
         FROM notifications n
         JOIN incidents i ON i.session_id=n.session_id AND i.id=n.incident_id
         WHERE {where_sql}""",
        **params,
    ).one()

    attempt_row = run(
        conn,
        f"""SELECT
           count(*) AS total,
           count(*) FILTER (WHERE e.payload->>'outcome'='delivered') AS succeeded,
           count(*) FILTER (WHERE e.payload->>'outcome' IN ('blocked','unreachable')) AS failed,
           count(*) FILTER (WHERE e.payload->>'outcome'='unreachable') AS unreachable_attempts,
           count(*) FILTER (WHERE e.payload->>'outcome'='blocked') AS blocked_attempts
         FROM events e
         JOIN incidents i ON i.session_id=e.session_id AND i.id=e.incident_id
         WHERE e.event_type='notification_delivery_attempted' AND {where_sql}""",
        **params,
    ).one()

    comm_rows = run(
        conn,
        f"""SELECT
           e.event_seq,
           e.incident_id,
           e.event_type,
           e.payload,
           e.simulated_s,
           e.created_at,
           i.type AS incident_type,
           i.site AS incident_site,
           d.display_name AS incident_location,
           i.description AS incident_description
         FROM events e
         JOIN incidents i ON i.session_id=e.session_id AND i.id=e.incident_id
         JOIN departments d ON d.id=i.site
         WHERE e.event_type IN ('notification_delivery_attempted','notification_acknowledged')
           AND {where_sql}
         ORDER BY e.event_seq ASC""",
        **params,
    ).all()

    attempt_total = attempt_row["total"]
    resp_included = inc_row["resp_included"]
    avg_resp = inc_row["avg_resp_sim_s"]
    delivered_only = notif_row["delivered_count"]
    acknowledged_count = notif_row["acknowledged_count"]

    return {
        "filters": {
            "from": from_dt.isoformat() if from_dt is not None else None,
            "to": to_dt.isoformat() if to_dt is not None else None,
            "type": inc_type,
            "status": inc_status,
        },
        "metric_scopes": {
            "incidents": "filtered_incident_cohort",
            "notifications": "filtered_incident_cohort",
            "delivery_attempts": "filtered_incident_cohort",
            "response_time": "filtered_incident_cohort",
            "communications": "filtered_incident_cohort",
            "departments": "current_session_state",
        },
        "incidents": {
            "total": inc_row["total"],
            "resolved_count": inc_row["resolved_count"],
            "cancelled_count": inc_row["cancelled_count"],
            "by_status": {
                "reported": inc_row["reported_count"],
                "classified": inc_row["classified_count"],
                "dispatching": inc_row["dispatching_count"],
                "responding": inc_row["responding_count"],
                "resolved": inc_row["resolved_count"],
                "cancelled": inc_row["cancelled_count"],
            },
            "by_severity": {
                "low": inc_row["low_count"],
                "medium": inc_row["medium_count"],
                "high": inc_row["high_count"],
                "critical": inc_row["critical_count"],
            },
            "by_type": {
                "medical": inc_row["medical_count"],
                "fire": inc_row["fire_count"],
                "security": inc_row["security_count"],
                "disaster": inc_row["disaster_count"],
            },
        },
        "notifications": {
            "total": notif_row["total"],
            "delivered_total": delivered_only + acknowledged_count,
            "awaiting_reply_count": delivered_only,
            "replied_count": acknowledged_count,
            "by_status": {
                "pending": notif_row["pending_count"],
                "delivered": delivered_only,
                "blocked": notif_row["blocked_count"],
                "unreachable": notif_row["unreachable_count"],
                "acknowledged": acknowledged_count,
            },
        },
        "delivery_attempts": {
            "total": attempt_total,
            "succeeded": attempt_row["succeeded"],
            "failed": attempt_row["failed"],
            "unreachable": attempt_row["unreachable_attempts"],
            "blocked": attempt_row["blocked_attempts"],
            "denominator": attempt_total,
            "success_rate": round(attempt_row["succeeded"] / attempt_total, 4)
            if attempt_total
            else None,
            "failure_rate": round(attempt_row["failed"] / attempt_total, 4)
            if attempt_total
            else None,
            "unit": "attempts",
        },
        "response_time": {
            "average_sim_s": round(float(avg_resp), 2)
            if avg_resp is not None
            else None,
            "included_count": resp_included,
            "excluded_unresponded_count": inc_row["resp_excluded"],
            "denominator": resp_included,
            "unit": "simulated_seconds",
        },
        "communications": [_communication_item(row) for row in comm_rows],
        "departments": department_states(conn, session),
        "topology_revision": session["topology_revision"],
        "sim_time_s": session["sim_time_s"],
        "as_of": datetime.now(UTC).isoformat(),
        "source": "educational_simulation",
        "runtime_verified": False,
    }
