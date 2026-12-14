import json
from collections import Counter
from hashlib import sha256
from pathlib import Path

SNAPSHOT = Path(__file__).resolve().parents[1] / "data" / "topology.snapshot.json"
DIGEST = "818ebc165dd9a0eb109a1d30a6cc11748b912ee0bc0538f55a5d12b206091fd9"
SOURCE = "2bf38805c02801c3adcd8134d305d4dd4531776e737d99e37d3c0a85f6affd1d"
POWER = "Power Distribution Device"


def validate(snapshot):
    if snapshot["schema_version"] != 1 or snapshot["source"] != {
        "filename": "cnproject.pkt",
        "sha256": SOURCE,
        "packet_tracer_version": "9.0.1.0858",
        "kind": "saved_snapshot",
        "runtime_verified": False,
    }:
        raise ValueError("Unexpected provenance")
    nodes, links = snapshot["nodes"], snapshot["links"]
    for items, count in [(nodes, 36), (links, 34)]:
        ids = {item["id"] for item in items}
        if len(items) != count or len(ids) != count or not all(ids):
            raise ValueError("Invalid inventory or duplicate identifier")
    if Counter(n["type"] for n in nodes) != {
        "Pc": 16,
        "Switch": 6,
        "Router": 6,
        "Server": 5,
        POWER: 3,
    }:
        raise ValueError("Unexpected device types")
    packet_nodes = {n["id"] for n in nodes if n["type"] != POWER}
    endpoints = {link[key] for link in links for key in ("source", "target")}
    if endpoints != packet_nodes or any(
        link["source"] == link["target"] for link in links
    ):
        raise ValueError("Invalid packet endpoints")
    backups = sorted(
        sorted((link["source"], link["target"])) for link in links if link["backup"]
    )
    if backups != [["FRouter", "RRouter"], ["HRouter", "PRouter"]]:
        raise ValueError("Unexpected backup links")


def load_snapshot(path):
    raw = path.read_bytes()
    # Only the reviewed, sanitized export may cross the API boundary.
    if sha256(raw).hexdigest() != DIGEST:
        raise ValueError("Unreviewed snapshot")
    snapshot = json.loads(raw)
    validate(snapshot)
    return snapshot
