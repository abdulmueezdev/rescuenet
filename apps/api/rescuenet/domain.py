"""Fictional teaching scenarios. No real-world response recommendations."""

from hashlib import sha256

POOLS = {
    "hospital": ("ambulance", 4),
    "police": ("patrol", 4),
    "fire": ("fire_engine", 3),
    "rescue": ("rescue_team", 3),
}
PRIMARY = {
    "medical": "hospital",
    "security": "police",
    "fire": "fire",
    "disaster": "rescue",
}
FLAGS = {"immediate_danger": 3, "hazard_active": 2, "infrastructure_blocked": 1}
SCENARIOS = {
    "medical_small": ("medical", "hospital", 1, False, False, False),
    "fire_multi": ("fire", "hospital", 6, True, True, False),
    "security": ("security", "police", 3, True, False, False),
    "disaster_critical": ("disaster", "rescue", 20, True, True, True),
}
MAX_SEED = 2**31 - 1
STATES = (
    "reported",
    "classified",
    "dispatching",
    "responding",
    "resolved",
    "cancelled",
)
TERMINAL = ("resolved", "cancelled")
TRANSITIONS = {
    "reported": ("classified", "cancelled"),
    "classified": ("dispatching", "cancelled"),
    "dispatching": ("responding", "cancelled"),
    "responding": ("resolved", "cancelled"),
    "resolved": (),
    "cancelled": (),
}


def transition(current, target, ready=False):
    if target not in TRANSITIONS.get(current, ()) or (
        target == "responding" and not ready
    ):
        raise ValueError("Invalid incident transition.")
    return target


def generate(seed, index, scenario=None):
    if scenario is None:
        digest = sha256(f"rescuenet-v1:{seed}:{index}".encode()).digest()
        scenario = tuple(SCENARIOS)[digest[0] % len(SCENARIOS)]
    return scenario, dict(
        zip(
            ("type", "site", "affected_count", *FLAGS), SCENARIOS[scenario], strict=True
        )
    )


def validate_report(data):
    if not isinstance(data, dict) or data.keys() - {
        "type",
        "site",
        "affected_count",
        "description",
        *FLAGS,
    }:
        raise ValueError("Unexpected incident fields.")
    for key, choices in (("type", PRIMARY), ("site", POOLS)):
        if not isinstance(data.get(key), str) or data[key] not in choices:
            raise ValueError(f"Invalid {key}.")
    count = data.get("affected_count")
    if type(count) is not int or not 0 <= count <= 100:
        raise ValueError("Affected count must be an integer from 0 to 100.")
    for flag in FLAGS:
        if type(data.get(flag)) is not bool:
            raise ValueError(f"{flag} must be a boolean.")
    description = data.get("description", "")
    if (
        not isinstance(description, str)
        or len(description) > 200
        or "\x00" in description
    ):
        raise ValueError("Use up to 200 characters of fictional text.")
    description.encode("utf-8")


def classify(data):
    validate_report(data)
    kind = data["type"]
    count = data["affected_count"]
    reasons = [{"reason": kind, "points": 2 if kind in ("fire", "disaster") else 1}]
    if count:
        label, points = (
            ("affected_1_4", 1)
            if count < 5
            else ("affected_5_19", 2)
            if count < 20
            else ("affected_20_100", 3)
        )
        reasons.append({"reason": label, "points": points})
    reasons.extend(
        {"reason": flag, "points": p} for flag, p in FLAGS.items() if data[flag]
    )
    score = sum(item["points"] for item in reasons)
    severity = (
        "low"
        if score <= 2
        else "medium"
        if score <= 4
        else "high"
        if score <= 6
        else "critical"
    )
    primary = PRIMARY[kind]
    departments = [primary]
    if kind == "disaster":
        departments.extend(("fire", "hospital", "police"))
    if kind == "fire" or (kind == "medical" and data["infrastructure_blocked"]):
        departments.append("rescue")
    if kind in ("security", "fire") and count:
        departments.append("hospital")
    demands = {
        d: {POOLS[d][0]: 2 if severity == "critical" and d == primary else 1}
        for d in departments
    }
    return {
        "score": score,
        "severity": severity,
        "score_breakdown": reasons,
        "demands": demands,
    }
