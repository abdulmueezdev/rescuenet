# API and persistence contract | v1.4

All paths under `/api/v1` except public static frontend. JSON UTF-8; UTC ISO 8601 timestamps; UUIDs as strings, snake_case, enums lower-case in JSON. OpenAPI 3.1 generated/maintained by Codex and checked against tests. No raw credentials/packet exports. Session cookie is opaque random high-entropy, store SHA-256 of token server-side; DB primary IDs do not grant access. All mutable queries scoped to authenticated demo session.

## Schema (PostgreSQL, Alembic migration)
| Table | Key fields and invariants |
|---|---|
| demo_sessions | id UUID PK, token_hash unique, created_at, expires_at, seed, sim_time_s >=0, version >=0, topology_revision >=0 |
| departments | id PK stable `hospital/police/fire/rescue`, display_name, snapshot_router_id, operations_vlan; immutable seed reference |
| resource_pools | session_id FK + department_id FK + resource_kind PK, capacity >=0; availability computed from active allocations; allocation transactions take sorted PostgreSQL advisory locks while pool definitions remain read-only to the runtime role |
| incidents | id UUID PK, session_id FK, type/site enum, affected_count 0..100, booleans, description <=200, severity, score, score_breakdown JSONB, status, version, reported_sim_s, responded_sim_s nullable, resolved_sim_s nullable, created_at, updated_at; unique(session_id,id) |
| notifications | id UUID PK, session_id, incident_id, department_id, status, required_resources JSONB, path_trace JSONB (<=8192 bytes), attempt_count (0..5), ack_trace JSONB (<=4096 bytes), created_at, updated_at; unique(session_id,incident_id,department_id) |
| allocations | id UUID PK, session_id, incident_id, department_id, resource_kind, units >0, status, released_at nullable; FKs to scoped incident and pool; partial unique active per incident/pool or single row increment under lock; no release twice |
| events | id UUID PK, session_id, incident_id nullable, event_seq, event_type, payload JSONB (bounded schema), simulated_s, created_at; unique(session_id,event_seq); append-only except session cleanup/reset |
| topology_overrides | session_id, link_id, disabled bool; PK(session_id,link_id), ID validated against snapshot |
| idempotency_keys | session_id, route, key, request_hash, status_code, response_json, expires_at; unique(session_id,route,key); conflicting payload ->409 |

Foreign keys enforce same-session associations through scoped references and transaction guards. Index incidents(session_id,status,created_at), events(session_id,event_seq), allocations(session_id,department_id,resource_kind,status). Mutation transactions lock the session, then incident/notification rows, then resource pools in stable order; use DB transactions and unique constraints for concurrent idempotency. Reset cleanup is scoped to the authenticated session. Seed reference rows at migration; seed pools on session creation/reset. PostgreSQL is required for lock behavior. Migrations are tested from empty and from the previous revision. Runtime and migration roles are separate. Ordinary mutations are capped at 500 per session and 120 per fixed 60-second window (anchored at `window_start`, resetting `writes` to 1 on the first accepted ordinary command after 60 seconds elapse, rather than a true sliding-window algorithm); ordinary events are capped at 1000. Up to 500 terminal/release events are reserved for recovery, with no more than 20 resets per session and five per fixed 60-second window (anchored at `reset_window_start`). Global session issuance (`POST /sessions`) uses a rolling 60-second window of 60 creations per minute. An incident can require at most four allocation rows, so the 100 incident limit reserves five terminal/release events per incident. Reset deletes event rows but preserves session version, event sequence, topology revision and lifetime counters. Sessions expire after 24 hours and reject further mutation. No automatic real-world action.

## Implemented in M02-A

[OpenAPI](../apps/api/openapi.json) defines the initial 12 operations. Public reads are health, ready and the fixed topology. Session creation is public with origin and bootstrap header checks. Session read and reset, department listing, incident list, report, generation, detail and event listing require the cookie. See [setup and request protocol](M02-A.md) for headers, quotas, replay semantics and pagination. M02-A had no lifecycle, allocation or delivery operation.

## Implemented in M02-B

The API now defines 16 operations. Incident report creates a classified incident with reported/classified events and pending notification rows. Dispatch enters `dispatching`, allocates only demand tied to acknowledged notifications, and reports each resource's demand, previous/new allocation, outstanding shortage and reason. Acknowledgment is accepted only after an already delivered status. No M02-B route delivers notifications; tests that exercise acknowledgment set `delivered` in controlled disposable-PostgreSQL fixtures and do not verify a network path. Responding requires all notifications acknowledged and all demand allocated. Resolution and cancellation release each active allocation once and preserve released history. Departments derive availability from active allocation rows.

Lifecycle writes use an expected incident version and commit with their event. Resolution requires `responding`; cancellation is available in any nonterminal state. Invalid state or stale incident/session version returns 409. The manual clock accepts an expected session version and integer seconds from 1 to 60, then persists one simulation event. It does not trigger a timer, delivery or dispatch. These endpoints remain session-owned, origin/CSRF protected and idempotent.

## Implemented in M03-A

The API now defines 19 operations in [OpenAPI](../apps/api/openapi.json) (version `1.2.0`).

- `GET /api/v1/topology` retains the immutable `saved_packet_tracer_snapshot` contract (`runtime_verified: false`).
- `GET /api/v1/topology/state` returns the authenticated session's `topology_revision`, sorted `disabled_links` from `topology_overrides`, `snapshot_provenance`, and unified `model_provenance` (`source`, `snapshot_source`, `snapshot_sha256`, `runtime_verified`, `backbone_illustrative_cost`, `backup_observed_cost` — `CTO-06` & `CTO-22`).
- `PATCH /api/v1/topology/links/:id` enables or disables a validated snapshot link (`link-01`..`link-34`) under full mutation protection (`CTO-14`: origin, CSRF, cookie, `Idempotency-Key`, `expected_revision`, ordinary quota, rollback, query-parameter rejection) and validated canonical method/link receipt identity (`CTO-16` & `CTO-19`: parameters checked against `^[A-Za-z0-9._-]{1,64}$`, `404` on invalid tokens). Setting a link to its current state is a no-op (`changed: false`) that leaves `topology_revision` unchanged and appends no misleading event.
- `POST /api/v1/network/trace` executes inside an authenticated, origin/CSRF-checked PostgreSQL `REPEATABLE READ, READ ONLY` transaction (`CTO-18`: single consistent snapshot across session revision and overrides; bounded 4 KiB JSON body, no `Idempotency-Key`, zero persistent mutations or quota usage) across the 27 valid IP endpoints (`422` for Layer 2 switches and power devices — `CTO-21`), returning deterministic OSPF/static routes, physical hops, tuple-matched `SERVER-ACCESS` ACL decisions (`transport_protocol`, `destination_port` — `CTO-20`), unified `model_provenance` (`CTO-22`), assumptions, and visualization steps. All authenticated read-only `GET` endpoints also use `REPEATABLE READ, READ ONLY`.
- `GET /api/v1/departments` derives `reachability` (`modeled_reachable` / `modeled_unreachable`), `router_reachable`, `endpoint_reachable`, `representative_origin`, `representative_endpoint`, `route_cost`, `uses_backup`, and `reachability_source` from the active session overlay.
- `POST /api/v1/session/reset` also deletes the caller's `topology_overrides` rows, increments `topology_revision` monotonically, and tombstones prior mutation receipts (`CTO-17`).

## Implemented in M03-B

M03-B brought the API to 21 operations. OpenAPI 1.3.1 also includes M04 strict UTC timestamp validation. Migration `0003_notification_delivery` extended notification runtime column grants for `path_trace`, `attempt_count` and `ack_trace`.

- `POST /api/v1/incidents/:id/dispatch` locks the session and incident notifications, runs `trace_packet()` directly (`HTTP -> <DeptEndpoint>`, `icmp` diagnostic proxy) for every `pending` notification without allocating yet (`delivered`, `unreachable`, `blocked`, or `422 unsupported_delivery_model`), persists `path_trace` and `attempt_count`, appends `notification_delivery_attempted` events, and allocates only acknowledged notifications whose department endpoint is currently reachable (`current_network_unreachable` shortage otherwise). Pre-checks total ordinary event capacity before any mutation.
- `POST /api/v1/incidents/:id/notifications/:nid/retry` retries `blocked` or `unreachable` notifications on nonterminal `dispatching` incidents up to **5 total attempts** (`409 attempt_limit_reached` when exhausted) using current session overrides and revision, under full origin/CSRF/idempotency/version/quota guards.
- `POST /api/v1/incidents/:id/notifications/:nid/ack` verifies reverse modeled return reachability (`<DeptEndpoint> -> HTTP`) before marking `acknowledged`, returning `409 ack_return_path_unavailable` on failure while preserving historical `delivered` status and `path_trace`, and saving bounded `ack_trace` separately on success.
- `GET /api/v1/analytics` runs under `REPEATABLE READ, READ ONLY` with validated `from`/`to` (strict RFC 3339 UTC timestamps ending in `Z` or `+00:00`, with inclusive `from <= to` exclusive `to`), `type`, and `status` filters (`400 invalid_query` on malformed/duplicate params), returning SQL-aggregated `filtered_incident_cohort` counts, `notifications` (current `by_status` plus `delivered_total = delivered + acknowledged`, `awaiting_reply_count = delivered`, and `replied_count = acknowledged` so acknowledged notifications are not misread as zero deliveries), `delivery_attempts` (`denominator`, `null` rates at 0), `response_time` (`responded_sim_s - reported_sim_s`, `null` when empty, explicit included/excluded counts), cohort-filtered `communications[]` (ordered by `event_seq` with `incident_id`, `incident_type`, `incident_site`, `incident_location`, and `incident_description` joined from `incidents`/`departments`; no schema migration), and `current_session_state` (`departments`, `topology_revision`, `sim_time_s`, `as_of`). OpenAPI `1.6.0`.

## Target endpoint contract

The table includes 22 operations under `/api/v1`. M05 adds one read-only POST. See [scenario values](SIMULATION_SPEC.md#protocol-lessons).
Success envelope `{"data": ..., "meta":{"source":"educational_simulation","request_id":"..."}}`; errors `{"error":{"code":"...","message":"...","fields":{}},"request_id":"..."}`. Static snapshot uses `source:saved_packet_tracer_snapshot`, model output uses `source:educational_simulation`. Health has no secret details.

| Method/path | Body/query | Result |
|---|---|---|
| GET /health | — | 200 service liveness; no DB creds |
| GET /ready | — | 200 DB and snapshot loaded; 503 otherwise |
| POST /sessions | optional seed integer | 201 isolated session, cookie, CSRF nonce, expiry; rate limited |
| GET /session | — | session version/time/revision and limits |
| POST /session/reset | expected_version | 200 own session reset and refreshed seed state |
| GET /topology | — | immutable nodes/links + provenance |
| GET /topology/state | — | authenticated overlay, disabled links, revision, provenance |
| PATCH /topology/links/:id | disabled, expected_revision | 200 updated revision/state (or no-op if unchanged) |
| POST /network/trace | source_id,destination_id,protocol, optional mode/port | ordered steps, route/cost/outcome/revision, disabled_links from that same read, no mutations |
| POST /labs/:lesson/trace | exactly `{"scenario":"…"}` | revision, disabled links, provenance, assumptions, steps, decision, summary, route and mappings |
| GET /departments | — | modeled reachable status and resource capacities/availability |
| GET /incidents | status,type,severity,cursor,limit<=50 | scoped ordered paginated list |
| POST /incidents | type,site,affected_count,immediate_danger,hazard_active,infrastructure_blocked,description? | 201 classified incident, reasons, notification list; idempotency key |
| POST /incidents/generate | optional scenario or seed | 201 same contract; idempotency key |
| GET /incidents/:id | — | full detail, timeline, notifications, allocations |
| POST /incidents/:id/dispatch | expected_version | 200 dispatching state, eligible allocations and explicit shortages; repeat with fresh incident version |
| POST /incidents/:id/notifications/:nid/ack | expected_version | 200 acknowledged notification + return `ack_trace` (or `409 ack_return_path_unavailable`) |
| POST /incidents/:id/notifications/:nid/retry | expected_version | 200 retried delivery attempt (max 5 total attempts; `409 attempt_limit_reached`) |
| POST /incidents/:id/transition | target (`responding`,`resolved`,`cancelled`),expected_version | 200 updated incident and resources |
| POST /simulation/step | expected_version, integer seconds 1..60 | 200 bounded clock advancement and one newly recorded event |
| GET /analytics | optional from/to UTC, type,status | aggregates, denominator, unit, as_of; empty data safe |
| GET /events | cursor,limit<=100 | chronological session timeline |

All state-changing endpoints require JSON, CSRF header, session ownership, and (except session creation) version or revision as applicable. Use idempotency key for every non-idempotent mutation; keys generated once per UI intent and retained through retries. 400 malformed JSON/invalid query; 401 missing/expired session; 403 CSRF/origin failure; 404 unknown or out-of-session ID; 409 version/state/duplicate payload mismatch; 422 field validation; 429 bounded rate/quotas with retry guidance; 503 transient DB issue; no stack traces. For partial dispatch return 200 with explicit shortage, never pretend full success. 201 create; request timeout does not imply rollback: retry same idempotency key.

## Example (illustrative, not observed runtime)
POST `/api/v1/incidents` with `Idempotency-Key` and CSRF header:
```json
{"type":"fire","site":"hospital","affected_count":6,"immediate_danger":true,"hazard_active":true,"infrastructure_blocked":false,"description":"Training scenario"}
```
Score 2+2+3+2=9, critical. Required fire engines 2, rescue team 1, ambulance 1. Example response shape:
```json
{"data":{"id":"<uuid>","status":"classified","severity":"critical","score":9,"score_breakdown":[{"reason":"fire","points":2},{"reason":"affected_5_19","points":2},{"reason":"immediate_danger","points":3},{"reason":"hazard_active","points":2}],"version":1,"notifications":[{"department_id":"fire","status":"pending"},{"department_id":"rescue","status":"pending"},{"department_id":"hospital","status":"pending"}]},"meta":{"source":"educational_simulation","request_id":"<uuid>"}}
```
Return complete DTOs in actual implementation; example abbreviated. In M03-B, initial dispatch evaluates modeled reachability for pending notifications (`delivered`/`blocked`/`unreachable`); after return-path-verified acknowledgment, a subsequent dispatch allocates eligible demand unless current connectivity has failed (`current_network_unreachable`). Client must invalidate related queries, display errors and handle version conflicts by refreshing rather than overwriting. No frontend-local authoritative resources or fake success responses.

## Lesson contract · OpenAPI 1.4.0

`POST /api/v1/labs/{lesson}/trace` uses the scoped session cookie, trusted origin and CSRF checks. An unknown lesson returns 404. Missing, extra or mismatched scenario fields return 422. The handler checks the lesson/scenario pair against `SCENARIOS`. A successful response may describe a failed network decision. Steps have stable IDs, title, explanation, changed state, ordered node/link IDs, packet fields, decision and optional algorithm state. At most 32 steps and two PAT mappings. No idempotency receipt, mutation quota consumption, simulation tick, event, schema or privilege change. Repeated requests at the same topology return the same data with independent request IDs.
