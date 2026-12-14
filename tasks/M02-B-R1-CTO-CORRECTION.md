# M02-B-R1 · Antigravity handover and CTO-15 rate-limit rollover repair

**Authorization:** CTO reviewed PR [#3](https://github.com/abdulmueezdev/rescuenet/pull/3) on `feat/m02-b-resource-lifecycle` (head `6fc4afdf24ac2af1a1b020aab6b42bf39f95bffa`, based on accepted `main` merge `89dbbc15b828c4eee815385cd2d4c32a467f8be5`) and issued changes-requested for defect **CTO-15**. Google Antigravity assumes implementation from Codex on the existing branch and PR. Do not merge PR #3 or begin M03 until CTO re-review accepts the corrected head.

## Defect CTO-15 — Root cause

In `apps/api/rescuenet/sessions.py` (`scoped()`), when an ordinary command arrived after the fixed 60-second window (`window_start`) had elapsed (`recent` was `False`), the `UPDATE demo_sessions` statement updated `window_start = :now` but unconditionally executed `writes = writes + :write` instead of resetting `writes` to `1`. Once a session reached `writes = 120`, the first accepted ordinary command in the new window incremented `writes` to `121`, causing all subsequent ordinary commands in the new window to fail with HTTP `429`.

## Acceptance criteria

- Fix the rollover atomically inside the existing `scoped()` database transaction and `FOR UPDATE` session lock:
  - Ordinary command within the current fixed 60-second window increments `writes`.
  - First ordinary command in a new fixed 60-second window sets `writes = 1` and updates `window_start` to `now`.
  - Ordinary lifetime command counter (`ordinary_commands`, cap 500) remains monotonic across window rollovers and resets.
  - Recovery commands (`emergency=True` or terminal transitions) do not consume ordinary quota and do not reset the ordinary `window_start`.
  - Duplicate idempotent replays consume no additional quota.
  - Rejected (`409`/`422`) or rolled-back (`503`) commands consume no quota and do not advance `window_start`.
- Clarify honestly in documentation (`docs/API_AND_DATA.md`, `docs/M02-B.md`) that per-session ordinary and reset rate limits use a **fixed 60-second window** (not a true sliding-window algorithm), while global session issuance (`POST /api/v1/sessions`) uses a rolling 60-second window.
- Preserve the 500-command lifetime cap, 120-command per-window cap, 20/5 reset caps, Alembic migrations (`0001`, `0002`), frontend source, topology snapshot SHA-256 (`818ebc165dd9a0eb109a1d30a6cc11748b912ee0bc0538f55a5d12b206091fd9`), and original `cnproject.pkt` SHA-256 (`2bf38805c02801c3adcd8134d305d4dd4531776e737d99e37d3c0a85f6affd1d`).

## Required PostgreSQL regression tests

Verify against the real Flask API and disposable Docker PostgreSQL 16.16 (`python scripts/test_postgres.py`) using controlled database timestamps:

1. The 120th ordinary command in a window succeeds (`200`, `writes == 120`).
2. The 121st ordinary command in the same window returns `429` (`Retry-After: 60`).
3. After window expiration (`window_start` > 60s old), the next accepted ordinary command resets `writes` to `1` (`200`).
4. A subsequent command in the new window succeeds and sets `writes` to `2`.
5. The 500-command lifetime cap (`ordinary_commands`) does not reset across expired windows.
6. Recovery commands remain available when ordinary quota is exhausted and do not alter `ordinary_commands`, `writes`, or `window_start`.
7. Duplicate idempotent replays do not increment counters (including at window saturation).
8. Rejected (`409`, `422`) and rolled-back (`503`) transactions do not advance counters or `window_start`.
9. Concurrent ordinary commands at a window boundary (both rollover burst and cap boundary burst) serialize cleanly without corrupting quota state.

## Handover and CTO register deliverables

- Update `AGENTS.md` to support both Google Antigravity and Codex without weakening engineering, security, skill, or verification rules.
- Record CTO-15 resolution and preserve CTO-16 and CTO-17 for M03 in `docs/ROADMAP.md` and `AImemory.md`.
- Update `AImemory.md` with the agent transition, reviewed PR #3 head, CTO-15 root cause/fix, actually activated skills and Antigravity MCP inventory, exact verification results, commit SHAs, and remaining boundaries.
