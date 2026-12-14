# API and persistence contract | v1.1

All paths under `/api/v1` except public static frontend. JSON UTF-8; UTC ISO 8601 timestamps; UUIDs as strings, snake_case, enums lower-case in JSON. OpenAPI 3.1 generated/maintained by Codex and checked against tests. No raw credentials/packet exports. Session cookie is opaque random high-entropy, store SHA-256 of token server-side; DB primary IDs do not grant access. All mutable queries scoped to authenticated demo session.

## Schema (PostgreSQL, Alembic migration)
| Table | Key fields and invariants |
|---|---|
| demo_sessions | id UUID PK, token_hash unique, created_at, expires_at, seed, sim_time_s >=0, version >=0, topology_revision >=0 |
| departments | id PK stable `hospital/police/fire/rescue`, display_name, snapshot_router_id, operations_vlan; immutable seed reference |
| resource_pools | session_id FK + department_id FK + resource_kind PK, capacity >=0; availability computed from active allocations, row lock for mutations |
| incidents | id UUID PK, session_id FK, type/site enum, affected_count 0..100, booleans, description <=200, severity, score, score_breakdown JSONB, status, version, reported_sim_s, responded_sim_s nullable, resolved_sim_s nullable, created_at, updated_at; unique(session_id,id) |
| notifications | id UUID PK, session_id, incident_id, department_id, status, required_resources JSONB, path_trace JSONB, attempt_count, timestamps; unique(session_id,incident_id,department_id) |
| allocations | id UUID PK, session_id, incident_id, department_id, resource_kind, units >0, status, released_at nullable; FKs to scoped incident and pool; partial unique active per incident/pool or single row increment under lock; no release twice |
| events | id UUID PK, session_id, incident_id nullable, event_seq, event_type, payload JSONB (bounded schema), simulated_s, created_at; unique(session_id,event_seq); append-only except session cleanup/reset |
| topology_overrides | session_id, link_id, disabled bool; PK(session_id,link_id), ID validated against snapshot |
| idempotency_keys | session_id, route, key, request_hash, status_code, response_json, expires_at; unique(session_id,route,key); conflicting payload ->409 |

Foreign keys must enforce same-session associations (composite FKs or explicit audited transaction guard). Index incidents(session_id,status,created_at), events(session_id,event_seq), allocations(session_id,department_id,resource_kind,status). Lock session version and relevant pools in stable order before reading or writing; use DB transaction and unique constraints for concurrent idempotency. Cascading cleanup on scoped session deletion only. Seed reference rows at migration; seed pools on session creation/reset. Test with PostgreSQL, not SQLite substitutes for lock behavior. Migrations tested in preview DB, separate direct DSN; runtime pooled DSN. Limit demo sessions and records per session (initial targets 100 incidents/session, 1000 events/session, 24h expiry; adjustable after review). Expired sessions reject mutations, no automatic real-world action.

## Implemented in M02-A

[OpenAPI](../apps/api/openapi.json) defines the 12 available operations. Public reads are health, ready and the fixed topology. Session creation is public with origin and bootstrap header checks. Session read and reset, department listing, incident list, report, generation, detail and event listing require the cookie. See [setup and request protocol](M02-A.md) for headers, quotas, replay semantics and pagination. Reachability is `unknown`. All notifications are pending. No allocation or delivery occurs.

## Target endpoint contract

The table includes future milestones. Topology overlays, traces, labs, dispatch, acknowledgments, retries, transitions, manual time and analytics are planned.
Success envelope `{"data": ..., "meta":{"source":"educational_simulation","request_id":"..."}}`; errors `{"error":{"code":"...","message":"...","fields":{}},"request_id":"..."}`. Static snapshot uses `source:saved_packet_tracer_snapshot`, model output uses `source:educational_simulation`. Health has no secret details.

| Method/path | Body/query | Result |
|---|---|---|
| GET /health | — | 200 service liveness; no DB creds |
| GET /ready | — | 200 DB and snapshot loaded; 503 otherwise |
| POST /sessions | optional seed integer | 201 isolated session, cookie, CSRF nonce, expiry; rate limited |
| GET /session | — | session version/time/revision and limits |
| POST /session/reset | expected_version | 200 own session reset and refreshed seed state |
| GET /topology | — | immutable nodes/links + overlay/revision/provenance |
| PATCH /topology/links/:id | disabled, expected_revision | 200 updated revision/state |
| POST /network/trace | source_id,destination_id,protocol, optional mode/port | ordered steps, route/cost/outcome/revision, no mutations |
| POST /labs/:lesson/trace | allowed lesson-specific parameters | deterministic ordered trace, explanatory fields |
| GET /departments | — | modeled reachable status and resource capacities/availability |
| GET /incidents | status,type,severity,cursor,limit<=50 | scoped ordered paginated list |
| POST /incidents | type,site,affected_count,immediate_danger,hazard_active,infrastructure_blocked,description? | 201 classified incident, reasons, notification list; idempotency key |
| POST /incidents/generate | optional scenario or seed | 201 same contract; idempotency key |
| GET /incidents/:id | — | full detail, timeline, notifications, allocations |
| POST /incidents/:id/dispatch | expected_version | 200 per-dept delivery, allocations where acked, shortages; repeat with fresh version |
| POST /incidents/:id/notifications/:nid/ack | expected_version | 200 acknowledged notification |
| POST /incidents/:id/notifications/:nid/retry | expected_version | 200 trace/retry status (only eligible states) |
| POST /incidents/:id/transition | target (`responding`,`resolved`,`cancelled`),expected_version | 200 updated incident and resources |
| POST /simulation/step | expected_version, seconds 1..60 | 200 simulated time + newly recorded event(s) |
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
Return complete DTOs in actual implementation; example abbreviated. Dispatch delivers notifications first; after acknowledgment dispatch retry allocates remaining demands. Client must invalidate related queries, display errors and handle version conflicts by refreshing rather than overwriting. No frontend-local authoritative resources or fake success responses.
