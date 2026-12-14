# M02-B · Incident lifecycle, allocation and resource recovery

**Authorization:** CTO approved M02-A head `ecbec83ac6cf8820e1d55f1de511977398b2ecb9`, merged by owner/CTO at `89dbbc15b828c4eee815385cd2d4c32a467f8be5`. Start from `main` at that merge. Branch `feat/m02-b-resource-lifecycle`. Open one review PR. Do not merge it or proceed to M03.

## Scope and acceptance

- Keep Flask, PostgreSQL, the approved frontend, session isolation, M00 snapshot and original `.pkt`. No new animation dependencies, cloud resources, deployment, real dispatch or external notification.
- Resolve CTO-09 by widening idempotency route storage through a forward Alembic migration. Canonical route identity includes operation and UUID target identifiers. Preserve replay of existing M02-A receipts. Verify full acknowledgment path length, distinct targets, conflicting bodies and UUID casing.
- Resolve CTO-10 by tombstoning all receipts made stale by reset. Serialize reset and commands through the authenticated session lock. Clear the caller's sandbox and active allocations. Keep session version, event sequence and topology revision monotonic so old revisions never become valid again.
- Resolve CTO-12 with separate, bounded ordinary and recovery budgets. Terminal transitions, release events and resets must remain possible after ordinary command/event limits. State exact caps, preserve the 100 incident limit and ensure recovery capacity cannot grow without bound.
- Implement a centralized lifecycle policy for `reported → classified → dispatching → responding → resolved`, with cancellation from any nonterminal state. Creation continues to persist initial reported/classified events atomically. Invalid or terminal transitions and stale incident versions return 409. Validate same-session incident and notification ownership.
- Dispatch only allocates demand attached to acknowledged notifications. Pending notifications stay pending. Acknowledgment requires a notification already marked delivered by a controlled fixture or a future modeled mechanism. Add no status-setting endpoint or fabricated delivery.
- Lock resource pools in deterministic order within PostgreSQL transactions. Derive availability from capacity minus active allocation units. Enforce demand and capacity, allow partial allocation, expose required, previous, newly allocated, outstanding units and shortage reasons. Repeated dispatch allocates remaining demand only.
- Resolve only from responding. Cancellation is valid from every nonterminal state. Resolution and cancellation release only active allocations for the owned incident, retain allocation history and append lifecycle/release events atomically. Repeated terminal operations cannot release twice.
- Add bounded `POST /api/v1/simulation/step` with expected session version and integer seconds 1–60. Persist one ordered event and simulated clock update atomically. No timer, delivery or automatic dispatch.
- Add status filters for lifecycle states, update department availability from active allocation records, and extend OpenAPI/request/response validation to every exposed operation.
- Keep CTO-11, CTO-13 and CTO-14 assigned to public readiness/deployment or M03 work. Do not implement M03 routes, topology changes or notification delivery here.

## Required PostgreSQL verification

- Run the existing Docker PostgreSQL 16.16 isolated harness. Test migration from empty and upgrade from revision `0001` with existing session, incident and receipt data. Verify the runtime role receives only required table/column privileges.
- Test all lifecycle transitions, stale versions, terminal rejection, CSRF/origin and cross-session incident/notification access.
- Test pending acknowledgment rejection, controlled delivered acknowledgment, partial allocation, exact shortages, no over-allocation, availability, dispatch retries, conflicting/replayed keys and UUID-canonical route identities.
- Compete concurrently for three fire engines with two critical fire incidents demanding two each. Active units must not exceed three and remaining demand must report shortage. Test concurrent duplicate dispatch and rollback after injected allocation, release and step failures.
- Test cancellation after partial allocation, exactly-once release, retry after release, reset with active allocation, receipt invalidation and concurrent reset/command serialization.
- Exhaust ordinary command and event quotas, then demonstrate bounded cancellation/release and reset recovery. Confirm maximum event and reset/recovery storage bounds.
- Run all prior M02-A and M00 tests, OpenAPI validation, Ruff, frontend lint/typecheck/unit/build, Playwright/axe and database browser integration. Preserve the `.pkt` digest, snapshot digests and frontend source.

## Boundaries

M02-B does not provide a complete public dispatch journey. No notification is marked delivered by these routes. Only a delivered notification may be acknowledged. Tests may set that state directly in the disposable test database and must label this as component integration evidence. Graph traces, delivery, retry, routing, topology mutation, reachability and protocol simulation remain M03. No production deployment or paid infrastructure.

## Review evidence

Record merge and base SHAs, skill versions and audit, migration evidence, exact tests, concurrency/shortage/release/reset results, CI URL, PR URL, limitations and the M03 gate in `AImemory.md` before review.
