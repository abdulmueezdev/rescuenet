from flask import Blueprint

from .db import run
from .incidents import append_event
from .labs import SCENARIOS, lesson_trace
from .network_model import model_provenance, trace_packet
from .sessions import (
    Problem,
    disabled_links,
    ensure_event_capacity,
    invalid,
    network_graph,
    scoped,
)

network = Blueprint("network", __name__, url_prefix="/api/v1")

_network_graph = network_graph
_disabled_links = disabled_links


@network.get("/topology/state")
@scoped
def topology_state(conn, session):
    net = _network_graph()
    return {
        "topology_revision": session["topology_revision"],
        "disabled_links": _disabled_links(conn, session["id"]),
        "snapshot_provenance": {**net.snapshot_source},
        "model_provenance": model_provenance(net),
    }


@network.patch("/topology/links/<link_id>")
@scoped
def patch_link(conn, session, body, link_id):
    net = _network_graph()
    if link_id not in net.links:
        raise Problem(404, "not_found", "Link not found.")
    if (
        set(body) != {"disabled", "expected_revision"}
        or type(body["disabled"]) is not bool
        or type(body["expected_revision"]) is not int
        or body["expected_revision"] < 0
    ):
        invalid(
            "Supply disabled as boolean and expected_revision as nonnegative integer."
        )
    if body["expected_revision"] != session["topology_revision"]:
        raise Problem(
            409, "stale_revision", "Refresh topology state before updating links."
        )

    sid = session["id"]
    disabled = body["disabled"]
    existing = run(
        conn,
        "SELECT disabled FROM topology_overrides WHERE session_id=:sid AND link_id=:lid",
        sid=sid,
        lid=link_id,
    ).one_or_none()
    currently_disabled = bool(existing["disabled"]) if existing else False

    if currently_disabled == disabled:
        return {
            "link_id": link_id,
            "disabled": currently_disabled,
            "changed": False,
            "topology_revision": session["topology_revision"],
            "disabled_links": _disabled_links(conn, sid),
            "event_seq": None,
        }, 200

    ensure_event_capacity(conn, sid, ordinary=1)
    if disabled:
        run(
            conn,
            """INSERT INTO topology_overrides(session_id,link_id,disabled)
               VALUES(:sid,:lid,true)
               ON CONFLICT (session_id,link_id) DO UPDATE SET disabled=true""",
            sid=sid,
            lid=link_id,
        )
    else:
        run(
            conn,
            "DELETE FROM topology_overrides WHERE session_id=:sid AND link_id=:lid",
            sid=sid,
            lid=link_id,
        )

    new_rev = run(
        conn,
        "UPDATE demo_sessions SET topology_revision=topology_revision+1 WHERE id=:sid RETURNING topology_revision",
        sid=sid,
    ).one()["topology_revision"]
    event_seq = append_event(
        conn,
        session,
        None,
        "topology_link_disabled" if disabled else "topology_link_restored",
        {
            "link_id": link_id,
            "disabled": disabled,
            "topology_revision": new_rev,
        },
    )
    return {
        "link_id": link_id,
        "disabled": disabled,
        "changed": True,
        "topology_revision": new_rev,
        "disabled_links": _disabled_links(conn, sid),
        "event_seq": event_seq,
    }, 200


@network.post("/network/trace")
@scoped(read_only=True)
def trace(conn, session, body):
    net = _network_graph()
    allowed = {"source_id", "destination_id", "protocol", "mode", "port"}
    required = {"source_id", "destination_id", "protocol"}
    if not required.issubset(body) or (set(body) - allowed):
        invalid("Supply source_id, destination_id, protocol and optional mode or port.")
    for field in ("source_id", "destination_id", "protocol"):
        if not isinstance(body[field], str) or not body[field]:
            invalid(f"Field {field} must be a non-empty string.")
    if (
        "mode" in body
        and body["mode"] is not None
        and not isinstance(body["mode"], str)
    ):
        invalid("Mode must be a string.")

    disabled = frozenset(_disabled_links(conn, session["id"]))
    try:
        result = trace_packet(
            net,
            body["source_id"],
            body["destination_id"],
            body["protocol"],
            mode=body.get("mode"),
            port=body.get("port"),
            disabled_links=disabled,
            topology_revision=session["topology_revision"],
        )
        return {**result, "disabled_links": sorted(disabled)}
    except LookupError as exc:
        raise Problem(404, "not_found", str(exc)) from None
    except ValueError as exc:
        invalid(str(exc))


@network.post("/labs/<lesson>/trace")
@scoped(read_only=True)
def lab(conn, session, body, lesson):
    if lesson not in SCENARIOS:
        raise Problem(404, "not_found", "Unknown protocol lesson.")
    if set(body) != {"scenario"} or body["scenario"] not in SCENARIOS[lesson]:
        invalid("Select a scenario supported by this lesson.")
    return lesson_trace(
        _network_graph(),
        lesson,
        body["scenario"],
        frozenset(_disabled_links(conn, session["id"])),
        session["topology_revision"],
    )
