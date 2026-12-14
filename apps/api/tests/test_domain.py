from itertools import product

import pytest

from rescuenet.domain import (
    SCENARIOS,
    STATES,
    TERMINAL,
    TRANSITIONS,
    classify,
    generate,
    transition,
)

BASE = generate(1, 0, "medical_small")[1]


@pytest.mark.parametrize(
    "kind,primary",
    [
        ("medical", "hospital"),
        ("security", "police"),
        ("fire", "fire"),
        ("disaster", "rescue"),
    ],
)
@pytest.mark.parametrize(
    "count,bucket,points",
    [
        (0, None, 0),
        (1, "1_4", 1),
        (4, "1_4", 1),
        (5, "5_19", 2),
        (19, "5_19", 2),
        (20, "20_100", 3),
        (100, "20_100", 3),
    ],
)
def test_scores_and_demands(kind, primary, count, bucket, points):
    for danger, hazard, blocked in product((False, True), repeat=3):
        data = dict(
            BASE,
            type=kind,
            affected_count=count,
            immediate_danger=danger,
            hazard_active=hazard,
            infrastructure_blocked=blocked,
        )
        result = classify(data)
        reasons = [(kind, 1 if kind in ("medical", "security") else 2)]
        if bucket:
            reasons.append((f"affected_{bucket}", points))
        if danger:
            reasons.append(("immediate_danger", 3))
        if hazard:
            reasons.append(("hazard_active", 2))
        if blocked:
            reasons.append(("infrastructure_blocked", 1))
        score = sum(v for _, v in reasons)
        assert result["score_breakdown"] == [
            {"reason": k, "points": v} for k, v in reasons
        ]
        assert result["score"] == score
        assert (
            result["severity"]
            == (["low"] * 3 + ["medium"] * 2 + ["high"] * 2 + ["critical"] * 5)[score]
        )
        expected = {}
        for dept, unit, needed in [
            ("hospital", "ambulance", kind in ("medical", "disaster") or count > 0),
            ("police", "patrol", kind in ("security", "disaster")),
            ("fire", "fire_engine", kind in ("fire", "disaster")),
            (
                "rescue",
                "rescue_team",
                kind in ("fire", "disaster") or (blocked and kind == "medical"),
            ),
        ]:
            if needed:
                expected[dept] = {unit: 1 + int(score >= 7 and dept == primary)}
        assert result["demands"] == expected


@pytest.mark.parametrize(
    "invalid",
    [
        {"type": "other"},
        {"site": []},
        {"site": "here"},
        {"type": 1},
        {"affected_count": True},
        {"affected_count": 1.0},
        {"affected_count": -1},
        {"affected_count": 101},
        {"immediate_danger": 0},
        {"hazard_active": "false"},
        {"infrastructure_blocked": None},
        {"description": "a" * 201},
        {"description": None},
        {"description": "\0"},
        {"session_id": "x"},
    ],
)
def test_invalid_input(invalid):
    with pytest.raises(ValueError):
        classify(BASE | invalid)


def test_scenarios():
    assert classify(generate(0, 0, "fire_multi")[1])["score"] == 9
    assert set(SCENARIOS) == {
        "medical_small",
        "fire_multi",
        "security",
        "disaster_critical",
    }
    assert [generate(42, i)[0] for i in range(5)] == [
        "security",
        "fire_multi",
        "disaster_critical",
        "medical_small",
        "disaster_critical",
    ]
    assert classify(BASE | {"description": "a" * 200})["score"] == 2
    for field in BASE:
        with pytest.raises(ValueError):
            classify({k: v for k, v in BASE.items() if k != field})


def test_lifecycle_policy_accepts_only_documented_transitions():
    for current, targets in TRANSITIONS.items():
        for target in targets:
            assert transition(current, target, ready=target == "responding") == target
        for target in set(STATES) - set(targets):
            with pytest.raises(ValueError):
                transition(current, target, ready=True)
    assert TERMINAL == ("resolved", "cancelled")
    with pytest.raises(ValueError):
        transition("dispatching", "responding")
