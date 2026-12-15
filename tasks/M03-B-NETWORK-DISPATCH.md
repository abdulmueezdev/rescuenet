# Task M03-B — Network-Driven Emergency Dispatch, Retry, Acknowledgment & Analytics

- **Branch:** `feat/m03-b-network-dispatch`
- **Base (`main`):** `a2d9a4f2bcff9362f89fe28af55a294578ceb0a0` (PR #4 merge of approved M03-A-R1 head `17e770698d361c540a58e21992495f1bc3af9f6b`)
- **Status:** Authorized implementation in progress; M04 and cloud deployment remain not started.

## Scope & Acceptance Criteria

1. **Modeled Notification Delivery Proxy (`POST /api/v1/incidents/{id}/dispatch`):**
   - Call `trace_packet()` directly inside the locked PostgreSQL transaction using representative origin `HTTP` and department endpoint (`HOp1`, `POp1`, `FOp1`, `ROp1`) with `icmp` as a labeled educational reachability proxy for a synthetic notification envelope (no real packets or sessions).
   - Attempt only `pending` notifications in stable `department_id` order; never auto-acknowledge or auto-redeliver already-attempted rows.
   - Persist `status` (`delivered` | `unreachable` | `blocked`), incremented `attempt_count` (1..5), bounded structured `path_trace` (<=8192 bytes) with `topology_revision`, logical/physical hops, route cost, and provenance, plus compact `notification_delivery_attempted` events. Reject `unsupported` trace outcomes with `422 unsupported_delivery_model` without fabricating delivery.
   - Return `topology_revision`, `delivery_attempts`, and `resources` while allocating zero units until notifications are acknowledged.

2. **Bounded Notification Retries (`POST /api/v1/incidents/{id}/notifications/{nid}/retry`):**
   - Allow retries only for `blocked` or `unreachable` notifications on nonterminal `dispatching` incidents, up to 5 total attempts (`attempt_count >= 5` -> `409 attempt_limit_reached`), guarded by cookie, origin, CSRF, idempotency, ordinary/event quotas, and `expected_version`.
   - Re-evaluate using current `topology_overrides` and `topology_revision` with no stale evidence reuse, background workers, or timers.

3. **Network-Aware Acknowledgment & Allocation:**
   - `POST /api/v1/incidents/{id}/notifications/{nid}/ack`: require `delivered` status (`409 notification_not_delivered`), trace reverse diagnostic path `<DeptEndpoint> -> HTTP`, reject unavailable return paths with `409 ack_return_path_unavailable` while preserving historical `path_trace`/`attempt_count`, and persist bounded `ack_trace` (<=4096 bytes) + `notification_acknowledged` event.
   - `allocate()`: check current modeled department endpoint reachability under the same locked transaction when allocating newly requested units; emit `current_network_unreachable` without revoking active allocations or historical acknowledgments.

4. **Database Schema & Least-Privilege Grants:**
   - Add Alembic migration `0003_notification_delivery` (without editing `0001` or `0002`) adding `notifications` constraints (`attempt_count BETWEEN 0 AND 5`, `path_trace` JSON object `<= 8192` bytes) and `ack_trace` JSONB (`<= 4096` bytes).
   - Extend `apps/api/migrations/grants.sql` only for `notifications` columns `path_trace`, `attempt_count`, and `ack_trace`.

5. **Session-Scoped Analytics (`GET /api/v1/analytics`):**
   - Authenticated `REPEATABLE READ, READ ONLY` endpoint supporting validated `from`, `to` (UTC ISO-8601), `type`, and `status` filters (reject invalid/duplicate/unsupported params with `400 invalid_query`).
   - Aggregate SQL counts (`incidents`, `notifications`, `delivery_attempts`, `response_time` as `responded_sim_s - reported_sim_s` with clear denominators and `null` for undefined rates/averages) plus current session `departments`, `topology_revision`, `sim_time_s`, `as_of`, and simulation labels.

6. **OpenAPI 3.1 Contract & End-to-End Verification (Scenarios A–H):**
   - Update `apps/api/openapi.json` to `1.3.0` covering all 21 operations and bounded DTO/event schemas.
   - Verify full public journeys without manual SQL notification updates (Scenarios A–H), migration `0001 -> 0003`, grants, concurrency, rollback, 105-test baseline preservation, web/Playwright/axe checks, Graphify refresh, and original `.pkt` / snapshot SHA-256 preservation.
