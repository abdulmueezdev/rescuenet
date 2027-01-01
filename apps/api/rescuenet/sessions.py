import hashlib
import hmac
import json
import re
import secrets
from collections import deque
from datetime import UTC, datetime
from functools import wraps
from threading import Lock
from time import monotonic
from urllib.parse import urlsplit
from uuid import uuid4

from flask import Blueprint, current_app, jsonify, request
from psycopg.types.json import Jsonb

from .db import run, transaction
from .domain import MAX_SEED, POOLS
from .network_model import evaluate_departments

api = Blueprint("api", __name__, url_prefix="/api/v1")
SESSION_LIMIT = 1000
SESSION_CREATION_WINDOW_LIMIT = 60
CLEANUP_BATCH_LIMIT = 100
REPORT_LIMIT = 100
EVENT_LIMIT = 1000
RECOVERY_EVENT_LIMIT = 500
RESET_LIMIT = 20
RESET_WINDOW_LIMIT = 5
RECOVERY_EVENTS = ("incident_resolved", "incident_cancelled", "allocation_released")
ROUTE_PARAM_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


class TrafficLimiter:
    """Bounded per-worker sliding-window limiter with hashed keys and no persistence."""

    def __init__(self, *, max_buckets=1024):
        self._max_buckets = max_buckets
        self._lock = Lock()
        self._entries: dict[bytes, deque[float]] = {}

    @staticmethod
    def _bucket_key(bucket: str, key: str) -> bytes:
        return hashlib.sha256(f"{bucket}:{key}".encode()).digest()[:16]

    def _prune(
        self, bucket_key: bytes, now: float, window: float
    ) -> deque[float] | None:
        cutoff = now - window
        dq = self._entries.get(bucket_key)
        if dq is not None:
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if not dq:
                del self._entries[bucket_key]
                return None
        return dq

    def _ensure_bucket(
        self, bucket_key: bytes, now: float, window: float
    ) -> deque[float]:
        dq = self._prune(bucket_key, now, window)
        if dq is None:
            cutoff = now - window
            if len(self._entries) >= self._max_buckets:
                stale = [
                    k
                    for k, vals in self._entries.items()
                    if not vals or vals[-1] <= cutoff
                ]
                for k in stale:
                    del self._entries[k]
                if len(self._entries) >= self._max_buckets:
                    del self._entries[next(iter(self._entries))]
            dq = deque()
            self._entries[bucket_key] = dq
        return dq

    def below(self, bucket: str, key: str, limit: int, window: float = 60.0) -> bool:
        bucket_key = self._bucket_key(bucket, key)
        now = monotonic()
        with self._lock:
            dq = self._prune(bucket_key, now, window)
            return dq is None or len(dq) < limit

    def allow(self, bucket: str, key: str, limit: int, window: float = 60.0) -> bool:
        bucket_key = self._bucket_key(bucket, key)
        now = monotonic()
        with self._lock:
            dq = self._ensure_bucket(bucket_key, now, window)
            if len(dq) >= limit:
                return False
            dq.append(now)
            return True


def caller_key() -> str:
    """Resolve caller key without trusting arbitrary client-controlled proxy headers."""
    if current_app.config.get("TRUST_VERCEL_FORWARDED"):
        header = request.headers.get("x-vercel-forwarded-for", "")
        if header:
            return header.split(",")[0].strip() or "direct"
    return request.remote_addr or "direct"


class Problem(Exception):
    def __init__(self, status, code, message):
        self.status, self.code, self.message = status, code, message


def success(data, source="educational_simulation"):
    return jsonify(data=data, meta={"source": source, "request_id": str(uuid4())})


def invalid(message="Invalid request fields."):
    raise Problem(422, "validation_error", message)


def reject():
    raise Problem(403, "forbidden", "Origin or CSRF check failed.")


def limited():
    raise Problem(429, "limit_reached", "Demo limit reached. Wait before trying again.")


def require_database():
    if not current_app.config["DATABASE_URL"]:
        raise Problem(503, "database_not_configured", "Database is not configured.")


def check_origin():
    origin = request.headers.get("Origin", "")
    if not origin or origin not in current_app.config["ALLOWED_ORIGINS"]:
        reject()
    url = urlsplit(origin)
    if current_app.config["COOKIE_SECURE"]:
        if url.scheme != "https":
            reject()
    elif url.scheme != "http" or url.hostname not in ("localhost", "127.0.0.1", "::1"):
        reject()


def csrf(token):
    return hmac.digest(token.encode(), b"rescuenet-csrf-v1", "sha256").hex()


def unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON field")
    return obj


def invalid_constant(value):
    raise ValueError("Non-finite JSON number")


def read_body():
    if request.mimetype != "application/json":
        raise Problem(415, "json_required", "Send application/json.")
    try:
        data = json.loads(
            request.get_data().decode("utf-8"),
            object_pairs_hook=unique_fields,
            parse_constant=invalid_constant,
        )
    except ValueError, RecursionError:
        raise Problem(400, "invalid_json", "Malformed JSON.") from None
    if not isinstance(data, dict):
        invalid()
    return data


def request_key():
    key = request.headers.get("Idempotency-Key", "")
    if not re.fullmatch(r"[A-Za-z0-9._:-]{1,128}", key):
        raise Problem(400, "invalid_key", "Supply an Idempotency-Key.")
    return key


def seed_value(value):
    if type(value) is not int or not 0 <= value <= MAX_SEED:
        invalid("Seed must be a nonnegative 32-bit signed integer.")
    return value


def extract_cookie_token(*, optional=False):
    token = request.cookies.get(current_app.config["DEMO_COOKIE_NAME"], "")
    if re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        return token
    if optional:
        return None
    raise Problem(401, "unauthorized", "Start a new demo session.")


def verify_csrf(token):
    if not hmac.compare_digest(
        request.headers.get("X-CSRF-Token", "").encode(), csrf(token).encode()
    ):
        reject()


def authenticated(
    conn, write=False, optional=False, require_csrf=False, lock_row=True, token=None
):
    token = token if token is not None else extract_cookie_token(optional=optional)
    row = None
    if token is not None:
        if (write or require_csrf) and not optional:
            verify_csrf(token)
        # Serialize commands per caller, including the receipt lookup and reset.
        lock = (" FOR UPDATE" if write else " FOR SHARE") if lock_row else ""
        row = run(
            conn,
            "SELECT * FROM demo_sessions WHERE token_hash=:digest" + lock,
            digest=hashlib.sha256(token.encode()).digest(),
        ).one_or_none()
    if row is None or row["expires_at"] <= datetime.now(UTC):
        if optional:
            return None
        limiter = current_app.extensions.get("traffic_limiter")
        if limiter is not None:
            limiter.allow(
                "auth_miss",
                caller_key(),
                current_app.config["AUTH_MISS_LIMIT"],
            )
        raise Problem(401, "unauthorized", "Start a new demo session.")
    return row


def session_data(row):
    return {
        "id": str(row["id"]),
        **{k: row[k] for k in ("seed", "version", "sim_time_s", "topology_revision")},
        "expires_at": row["expires_at"].isoformat(),
        "limits": {
            "incidents": REPORT_LIMIT,
            "events": EVENT_LIMIT,
            "recovery_events": RECOVERY_EVENT_LIMIT,
            "resets": RESET_LIMIT,
        },
    }


def seed_pools(conn, sid):
    for department, (kind, capacity) in POOLS.items():
        run(
            conn,
            """INSERT INTO resource_pools(session_id,department_id,resource_kind,capacity)
           VALUES(:sid,:department,:kind,:capacity)""",
            sid=sid,
            department=department,
            kind=kind,
            capacity=capacity,
        )


def fingerprint(body):
    return hashlib.sha256(
        json.dumps(body, sort_keys=True, separators=(",", ":")).encode()
    ).digest()


def route_identity():
    rule = request.url_rule.rule
    for name, value in (request.view_args or {}).items():
        text = str(value)
        if not ROUTE_PARAM_RE.fullmatch(text):
            raise Problem(404, "not_found", "Unknown route parameter.")
        rule = re.sub(
            rf"<(?:[^:>]+:)?{re.escape(name)}>",
            lambda _, v=text: v,
            rule,
        )
    identity = rule if request.method == "POST" else f"{request.method} {rule}"
    if len(identity) > 256:
        raise Problem(404, "not_found", "Route identity exceeds maximum length.")
    return identity


def event_usage(conn, sid):
    return run(
        conn,
        """SELECT count(*) FILTER (WHERE event_type NOT IN
             ('incident_resolved','incident_cancelled','allocation_released')) AS ordinary,
             count(*) FILTER (WHERE event_type IN
             ('incident_resolved','incident_cancelled','allocation_released')) AS recovery
           FROM events WHERE session_id=:sid""",
        sid=sid,
    ).one()


def ensure_event_capacity(conn, sid, ordinary=0, recovery=0):
    used = event_usage(conn, sid)
    if used["ordinary"] + ordinary > EVENT_LIMIT:
        limited()
    if used["recovery"] + recovery > RECOVERY_EVENT_LIMIT:
        limited()


def replay(conn, sid, key, digest):
    row = run(
        conn,
        """SELECT request_hash,status_code,response_json FROM idempotency_keys
      WHERE session_id=:sid AND route=:route AND key=:key""",
        sid=sid,
        route=route_identity(),
        key=key,
    ).one_or_none()
    if row is None:
        return None
    if row["request_hash"] != digest or row["response_json"] is None:
        raise Problem(
            409, "key_conflict", "This key belongs to a different or reset request."
        )
    return row["response_json"], row["status_code"]


def remember(conn, session, key, digest, status, data):
    run(
        conn,
        """INSERT INTO idempotency_keys(session_id,route,key,request_hash,status_code,response_json,expires_at)
       VALUES(:sid,:route,:key,:digest,:status,:data,:expires)""",
        sid=session["id"],
        route=route_identity(),
        key=key,
        digest=digest,
        status=status,
        data=Jsonb(data),
        expires=session["expires_at"],
    )


@api.post("/sessions")
def start():
    check_origin()
    if request.headers.get("X-CSRF-Token") != "create":
        reject()
    body = read_body()
    if body.keys() - {"seed"}:
        invalid()
    seed = (
        seed_value(body["seed"]) if "seed" in body else secrets.randbelow(MAX_SEED + 1)
    )
    key = request_key()
    digest = fingerprint(body)
    require_database()
    with transaction() as conn:
        previous = authenticated(conn, write=True, optional=True)
        if previous:
            cached = replay(conn, previous["id"], key, digest)
            if not cached:
                raise Problem(
                    409, "session_exists", "Use the current session or reset it."
                )
            return success(
                {**cached[0], "csrf_token": csrf(extract_cookie_token())}
            ), cached[1]
        # Bound anonymous issuance across workers without collecting client addresses.
        run(conn, "SELECT pg_advisory_xact_lock(8472401)")
        counts = run(
            conn,
            """SELECT count(*) AS total,
            count(*) FILTER (WHERE created_at>now()-interval '1 minute') AS recent,
            count(*) FILTER (WHERE expires_at<=now()) AS expired
            FROM demo_sessions""",
        ).one()
        if counts["recent"] >= SESSION_CREATION_WINDOW_LIMIT:
            limited()
        total = counts["total"]
        if counts["expired"] > 0:
            removed = run(
                conn,
                "SELECT public.cleanup_expired_demo_sessions(:batch) AS removed",
                batch=CLEANUP_BATCH_LIMIT,
            ).one()["removed"]
            total -= removed
        if total >= SESSION_LIMIT:
            limited()
        token = secrets.token_urlsafe(32)
        ttl = current_app.config["DEMO_SESSION_TTL_SECONDS"]
        row = run(
            conn,
            """INSERT INTO demo_sessions(token_hash,seed,expires_at)
            VALUES(:digest,:seed,now()+make_interval(secs=>:ttl)) RETURNING *""",
            digest=hashlib.sha256(token.encode()).digest(),
            seed=seed,
            ttl=ttl,
        ).one()
        seed_pools(conn, row["id"])
        data = session_data(row)
        remember(conn, row, key, digest, 201, data)
    response = success({**data, "csrf_token": csrf(token)})
    response.set_cookie(
        current_app.config["DEMO_COOKIE_NAME"],
        token,
        max_age=ttl,
        secure=current_app.config["COOKIE_SECURE"],
        httponly=True,
        samesite="Lax",
        path="/api/v1",
    )
    return response, 201


def scoped(fn=None, *, emergency=None, read_only=False):
    def decorate(fn):
        @wraps(fn)
        def handle(**kwargs):
            mutating = request.method in ("POST", "PATCH") and not read_only
            if mutating or read_only:
                check_origin()
            require_database()
            token = extract_cookie_token()
            if mutating or read_only:
                verify_csrf(token)
            limiter = current_app.extensions.get("traffic_limiter")
            if limiter is not None:
                if not limiter.below(
                    "auth_miss",
                    caller_key(),
                    current_app.config["AUTH_MISS_LIMIT"],
                ):
                    limited()
                if not mutating:
                    bucket = "trace" if read_only else "read"
                    limit = current_app.config[
                        "TRACE_RATE_LIMIT" if read_only else "READ_RATE_LIMIT"
                    ]
                    token_key = hashlib.sha256(token.encode()).hexdigest()
                    if not limiter.allow(bucket, token_key, limit):
                        limited()
            body = read_body() if (mutating or read_only) else None
            key = request_key() if mutating else None
            with transaction(read_only=not mutating) as conn:
                session = authenticated(
                    conn,
                    write=mutating,
                    require_csrf=read_only,
                    lock_row=mutating,
                    token=token,
                )
                if not mutating:
                    if read_only:
                        return success(fn(conn, session, body=body, **kwargs))
                    return success(fn(conn, session, **kwargs))
                digest = fingerprint(body)
                sid = session["id"]
                cached = replay(conn, sid, key, digest)
                if cached:
                    return success(cached[0]), cached[1]
                recovery = bool(emergency(body) if callable(emergency) else emergency)
                now = datetime.now(UTC)
                new_window = False
                if not recovery:
                    if session["ordinary_commands"] >= 500:
                        limited()
                    recent = (now - session["window_start"]).total_seconds() < 60
                    if recent and session["writes"] >= 120:
                        limited()
                    new_window = not recent
                run(
                    conn,
                    """UPDATE demo_sessions SET version=version+1,
                    ordinary_commands=ordinary_commands+:ordinary,
                    writes=CASE WHEN :new_window THEN 1 ELSE writes+:write END,
                    window_start=CASE WHEN :new_window THEN :now ELSE window_start END
                    WHERE id=:sid""",
                    sid=sid,
                    ordinary=int(not recovery),
                    write=int(not recovery),
                    new_window=new_window,
                    now=now,
                )
                data, status = fn(conn, session, body=body, **kwargs)
                remember(conn, session, key, digest, status, data)
                return success(data), status

        return handle

    return decorate(fn) if fn is not None else decorate


@api.get("/session")
@scoped
def current(conn, session):
    return {**session_data(session), "csrf_token": csrf(extract_cookie_token())}


@api.post("/session/reset")
@scoped(emergency=True)
def reset(conn, session, body):
    if (
        set(body) != {"expected_version"}
        or type(body["expected_version"]) is not int
        or body["expected_version"] < 0
    ):
        invalid("Supply expected_version as a nonnegative integer.")
    if body["expected_version"] != session["version"]:
        raise Problem(409, "stale_version", "Refresh the session before resetting.")
    sid = session["id"]
    now = datetime.now(UTC)
    recent = (now - session["reset_window_start"]).total_seconds() < 60
    if session["reset_count"] >= RESET_LIMIT or (
        recent and session["resets_in_window"] >= RESET_WINDOW_LIMIT
    ):
        limited()
    run(
        conn,
        """UPDATE demo_sessions SET reset_count=reset_count+1,
           resets_in_window=:count,reset_window_start=:start WHERE id=:sid""",
        sid=sid,
        count=session["resets_in_window"] + 1 if recent else 1,
        start=session["reset_window_start"] if recent else now,
    )
    run(conn, "DELETE FROM incidents WHERE session_id=:sid", sid=sid)
    run(conn, "DELETE FROM events WHERE session_id=:sid", sid=sid)
    run(conn, "DELETE FROM resource_pools WHERE session_id=:sid", sid=sid)
    run(conn, "DELETE FROM topology_overrides WHERE session_id=:sid", sid=sid)
    seed_pools(conn, sid)
    run(
        conn,
        "UPDATE idempotency_keys SET response_json=NULL WHERE session_id=:sid",
        sid=sid,
    )
    row = run(
        conn,
        """UPDATE demo_sessions SET sim_time_s=0,generated=0,
                    topology_revision=topology_revision+1
                    WHERE id=:sid RETURNING *""",
        sid=sid,
    ).one()
    return session_data(row), 200


def network_graph():
    net = current_app.extensions.get("network")
    if net is None:
        raise Problem(503, "snapshot_unavailable", "Saved topology unavailable.")
    return net


def disabled_links(conn, sid):
    return [
        row["link_id"]
        for row in run(
            conn,
            "SELECT link_id FROM topology_overrides WHERE session_id=:sid AND disabled ORDER BY link_id",
            sid=sid,
        )
    ]


def department_states(conn, session):
    net = network_graph()
    disabled = frozenset(disabled_links(conn, session["id"]))
    reach = evaluate_departments(net, disabled, session["topology_revision"])
    rows = run(
        conn,
        """SELECT d.*,p.resource_kind,p.capacity,
         p.capacity-COALESCE(sum(a.units) FILTER (WHERE a.status='active'),0) AS available
         FROM resource_pools p JOIN departments d ON d.id=p.department_id
         LEFT JOIN allocations a USING(session_id,department_id,resource_kind)
         WHERE p.session_id=:sid GROUP BY d.id,p.resource_kind,p.capacity ORDER BY d.id""",
        sid=session["id"],
    )
    return [{**row, **reach[row["id"]]} for row in rows]


@api.get("/departments")
@scoped
def departments(conn, session):
    return department_states(conn, session)
