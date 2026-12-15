import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { usePageMeta } from '../../app/usePageMeta'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForSeverity, toneForStatus } from '../../components/StatusBadge'
import {
  ApiError,
  type DispatchResult,
  type IncidentDetail,
  type Notification,
  acknowledgeNotification,
  describeApiError,
  dispatchIncident,
  getIncident,
  getTopologyState,
  listDepartments,
  retryNotification,
  transitionIncident,
} from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  INCIDENT_TYPE_LABELS,
  SCENARIO_LABELS,
  SCORE_REASON_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  formatSimTime,
  formatUtc,
  labelFor,
  shortId,
} from '../../lib/format'
import { SessionBar } from '../session/SessionBar'
import { sKey, useSession } from '../session/SessionContext'
import { SessionGate } from '../session/SessionGate'
import { EventTimeline } from './EventTimeline'
import { NotificationCard } from './NotificationCard'
import { ResourceAllocationTable } from './ResourceAllocationTable'

const LIFECYCLE_STAGES = [
  'reported',
  'classified',
  'dispatching',
  'responding',
  'resolved',
] as const

interface UncertainRetryAction {
  slot: string
  body: unknown
  label: string
  execute: (key: string) => Promise<void>
}

function IncidentDetailWorkspace({ incidentId }: { incidentId: string }) {
  const queryClient = useQueryClient()
  const { session, acquireKey, settleKey, handleAuthError, invalidateSessionData, syncSession } =
    useSession()

  const busyRef = useRef(false)
  const [busyLabel, setBusyLabel] = useState<string | null>(null)
  const [actionError, setActionError] = useState<{
    title: string
    message: string
    requestId?: string | null
  } | null>(null)
  const [whatChanged, setWhatChanged] = useState<string[]>([])
  const [dispatchResult, setDispatchResult] = useState<DispatchResult | null>(null)
  const [uncertainRetry, setUncertainRetry] = useState<UncertainRetryAction | null>(null)

  const sid = session?.id

  const detailQuery = useQuery({
    queryKey: sKey(sid, 'incident', incidentId),
    queryFn: ({ signal }) => getIncident(incidentId, signal),
    enabled: Boolean(sid),
  })

  const departmentsQuery = useQuery({
    queryKey: sKey(sid, 'departments'),
    queryFn: ({ signal }) => listDepartments(signal),
    enabled: Boolean(sid),
  })

  const topologyQuery = useQuery({
    queryKey: sKey(sid, 'topology-state'),
    queryFn: ({ signal }) => getTopologyState(signal),
    enabled: Boolean(sid),
  })

  useEffect(() => {
    for (const err of [detailQuery.error, departmentsQuery.error, topologyQuery.error]) {
      if (err) handleAuthError(err)
    }
  }, [detailQuery.error, departmentsQuery.error, topologyQuery.error, handleAuthError])

  async function runSerialized(
    label: string,
    slot: string,
    body: unknown,
    execute: (key: string) => Promise<void>,
  ) {
    if (!session || busyRef.current) return
    busyRef.current = true
    setBusyLabel(label)
    setActionError(null)
    setUncertainRetry(null)

    const { key } = acquireKey(slot, body)
    try {
      await execute(key)
      settleKey(slot)
      await invalidateSessionData(true)
    } catch (err) {
      if (handleAuthError(err)) return
      if (err instanceof ApiError && err.isUncertain()) {
        setUncertainRetry({ slot, body, label, execute })
        setActionError({
          title: `${label} timed out or lost connection`,
          message:
            'The server may have already applied this command. Retry the same request to safely reuse its idempotency key, or refresh state first.',
          requestId: err.requestId,
        })
      } else {
        settleKey(slot)
        if (err instanceof ApiError && err.code === 'stale_version') {
          await invalidateSessionData(true).catch(() => {})
          setActionError({
            title: 'Incident version changed',
            message: `${err.message} Latest incident state has been loaded below.`,
            requestId: err.requestId,
          })
        } else {
          await queryClient.invalidateQueries({ queryKey: sKey(sid) }).catch(() => {})
          await syncSession().catch(() => {})
          setActionError({
            title: `${label} rejected`,
            message: describeApiError(err),
            requestId: err instanceof ApiError ? err.requestId : null,
          })
        }
      }
    } finally {
      busyRef.current = false
      setBusyLabel(null)
    }
  }

  async function retryUncertain() {
    if (!uncertainRetry || !session || busyRef.current) return
    await runSerialized(
      uncertainRetry.label,
      uncertainRetry.slot,
      uncertainRetry.body,
      uncertainRetry.execute,
    )
  }

  if (detailQuery.isPending) {
    return (
      <div className="wrap py-8">
        <StateNotice
          kind="loading"
          title="Loading incident record"
          message="Fetching classification, notification delivery traces, resource allocations, and timeline."
        />
      </div>
    )
  }

  if (detailQuery.isError) {
    const notFound = detailQuery.error instanceof ApiError && detailQuery.error.status === 404
    return (
      <div className="wrap py-8">
        <StateNotice
          kind="error"
          title={notFound ? 'Incident not found in this session' : 'Could not load incident'}
          message={
            notFound
              ? 'This incident ID does not belong to your active browser session or was cleared by a session reset.'
              : describeApiError(detailQuery.error)
          }
          requestId={detailQuery.error instanceof ApiError ? detailQuery.error.requestId : null}
          action={
            <div className="flex flex-wrap gap-3">
              <Link className="btn-link primary" to="/command">
                Back to command center
              </Link>
              {!notFound && (
                <button type="button" onClick={() => void detailQuery.refetch()}>
                  Retry
                </button>
              )}
            </div>
          }
        />
      </div>
    )
  }

  const incident: IncidentDetail = detailQuery.data
  const departments = departmentsQuery.data ?? []
  const deptMap = new Map(departments.map((d) => [d.id, d]))
  const sevStyle = toneForSeverity(incident.severity)
  const stStyle = toneForStatus(incident.status)

  const terminal = incident.status === 'resolved' || incident.status === 'cancelled'
  const hasPending = incident.notifications.some((n) => n.status === 'pending')
  const allAcknowledged = incident.notifications.every((n) => n.status === 'acknowledged')
  const activeAllocatedByDept = new Map<string, number>()
  for (const alloc of incident.allocations) {
    if (alloc.status === 'active') {
      activeAllocatedByDept.set(
        alloc.department_id,
        (activeAllocatedByDept.get(alloc.department_id) ?? 0) + alloc.units,
      )
    }
  }
  const totalOutstanding = terminal
    ? 0
    : incident.notifications.reduce((sum, notif) => {
        const req = Object.values(notif.required_resources)[0] ?? 0
        const allocated = activeAllocatedByDept.get(notif.department_id) ?? 0
        return sum + Math.max(0, req - allocated)
      }, 0)

  const canDispatch =
    !terminal &&
    incident.status !== 'responding' &&
    (incident.status === 'classified' || hasPending || totalOutstanding > 0)
  const canRespond = incident.status === 'dispatching' && allAcknowledged && totalOutstanding === 0
  const canResolve = incident.status === 'responding'
  const canCancel = !terminal
  const busy = busyLabel !== null

  const dispatchButtonText =
    busyLabel === 'Dispatch'
      ? 'Dispatching…'
      : incident.status === 'classified' || hasPending
        ? 'Dispatch notifications'
        : 'Dispatch to allocate'

  function handleDispatch() {
    if (!session) return
    const body = { expected_version: incident.version }
    void runSerialized(
      'Dispatch',
      `incident:${incident.id}:dispatch:v${incident.version}`,
      body,
      async (key) => {
        const result = await dispatchIncident(
          incident.id,
          incident.version,
          session.csrf_token,
          key,
        )
        setDispatchResult(result)
        const changes: string[] = [
          `Incident version updated to ${result.version} at topology rev ${result.topology_revision}.`,
        ]
        if (result.delivery_attempts.length > 0) {
          for (const attempt of result.delivery_attempts) {
            changes.push(
              `${labelFor(DEPARTMENT_NAMES, attempt.department_id)} notification #${attempt.attempt_number}: ${attempt.status}.`,
            )
          }
        }
        for (const r of result.resources) {
          if (r.newly_allocated_units > 0) {
            changes.push(
              `Allocated ${r.newly_allocated_units} ${r.resource_kind.replaceAll('_', ' ')} to ${labelFor(DEPARTMENT_NAMES, r.department_id)}.`,
            )
          }
          if (r.shortage_reason) {
            changes.push(
              `${labelFor(DEPARTMENT_NAMES, r.department_id)} shortage: ${r.shortage_reason.replaceAll('_', ' ')}.`,
            )
          }
        }
        setWhatChanged(changes)
      },
    )
  }

  function handleAck(notification: Notification) {
    if (!session) return
    const deptName = labelFor(DEPARTMENT_NAMES, notification.department_id)
    const body = { expected_version: incident.version }
    void runSerialized(
      `Acknowledge ${deptName}`,
      `incident:${incident.id}:ack:${notification.id}:v${incident.version}`,
      body,
      async (key) => {
        const result = await acknowledgeNotification(
          incident.id,
          notification.id,
          incident.version,
          session.csrf_token,
          key,
        )
        setWhatChanged([
          `${deptName} notification acknowledged via return path at topology rev ${result.topology_revision} (cost ${result.ack_trace.route_cost}).`,
          `Incident version is now ${result.incident_version}.`,
        ])
      },
    )
  }

  function handleRetry(notification: Notification) {
    if (!session) return
    const deptName = labelFor(DEPARTMENT_NAMES, notification.department_id)
    const body = { expected_version: incident.version }
    void runSerialized(
      `Retry ${deptName} delivery`,
      `incident:${incident.id}:retry:${notification.id}:v${incident.version}`,
      body,
      async (key) => {
        const result = await retryNotification(
          incident.id,
          notification.id,
          incident.version,
          session.csrf_token,
          key,
        )
        setWhatChanged([
          `${deptName} retry #${result.attempt_count} at topology rev ${result.topology_revision}: ${result.status}.`,
          result.reason,
        ])
      },
    )
  }

  function handleTransition(target: 'responding' | 'resolved' | 'cancelled', label: string) {
    if (!session) return
    const body = { expected_version: incident.version, target }
    void runSerialized(
      label,
      `incident:${incident.id}:transition:${target}:v${incident.version}`,
      body,
      async (key) => {
        const updated = await transitionIncident(
          incident.id,
          incident.version,
          target,
          session.csrf_token,
          key,
        )
        setWhatChanged([
          `Incident transitioned to ${updated.status} (version ${updated.version}).`,
          ...(target === 'resolved' || target === 'cancelled'
            ? ['All active allocated resource units were released once.']
            : []),
        ])
      },
    )
  }

  const activeStageIndex = LIFECYCLE_STAGES.indexOf(
    incident.status as (typeof LIFECYCLE_STAGES)[number],
  )
  const flags = [
    incident.immediate_danger && 'Immediate danger',
    incident.hazard_active && 'Active hazard',
    incident.infrastructure_blocked && 'Blocked infrastructure',
  ].filter(Boolean) as string[]

  return (
    <div className="wrap py-8 stack-lg tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="btn-link" to="/command">
          Back to command center
        </Link>
        {topologyQuery.data && (
          <span className="meta-line">
            Current session topology rev {topologyQuery.data.topology_revision} · Disabled links:{' '}
            {topologyQuery.data.disabled_links.length}
          </span>
        )}
      </div>

      <section className="panel stack-md" aria-labelledby="incident-summary-heading">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="stack-xs min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={labelFor(SEVERITY_LABELS, incident.severity)}
                tone={sevStyle.tone}
                glyph={sevStyle.glyph}
              />
              <StatusBadge
                label={labelFor(STATUS_LABELS, incident.status)}
                tone={stStyle.tone}
                glyph={stStyle.glyph}
              />
              {incident.scenario && (
                <span className="scenario-tag">
                  Scenario: {labelFor(SCENARIO_LABELS, incident.scenario)}
                </span>
              )}
            </div>
            <h2 id="incident-summary-heading">
              {labelFor(INCIDENT_TYPE_LABELS, incident.type)} emergency at{' '}
              {labelFor(DEPARTMENT_NAMES, incident.site)}
            </h2>
            <p className="meta-line">
              ID {incident.id} · Version {incident.version} · Affected {incident.affected_count} ·{' '}
              {flags.length > 0 ? flags.join(', ') : 'No risk flags'}
            </p>
          </div>
          <div className="sim-times-box">
            <span>Reported sim: {formatSimTime(incident.reported_sim_s)}</span>
            <span>Responded sim: {formatSimTime(incident.responded_sim_s)}</span>
            <span>Resolved sim: {formatSimTime(incident.resolved_sim_s)}</span>
            <span>Created: {formatUtc(incident.created_at)}</span>
          </div>
        </div>

        {incident.description && (
          <p className="incident-description text-pretty">{incident.description}</p>
        )}

        <ol className="stepper" aria-label="Incident lifecycle progression">
          {LIFECYCLE_STAGES.map((stage, index) => {
            const done = activeStageIndex > index
            const current = incident.status === stage
            return (
              <li
                key={stage}
                className={current ? 'step-pill current' : done ? 'step-pill done' : 'step-pill'}
              >
                <span className="step-num">{index + 1}</span>
                <span>{labelFor(STATUS_LABELS, stage)}</span>
              </li>
            )
          })}
          {incident.status === 'cancelled' && (
            <li className="step-pill current cancelled">
              <span className="step-num">X</span>
              <span>Cancelled</span>
            </li>
          )}
        </ol>

        <div className="classification-box">
          <h3>Classification score: {incident.score} / 11</h3>
          <ul className="reason-chips">
            {incident.score_breakdown.map((item) => (
              <li key={item.reason} className="reason-chip">
                {SCORE_REASON_LABELS[item.reason] ?? `${item.reason} (+${item.points})`}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {actionError && (
        <StateNotice
          kind="error"
          title={actionError.title}
          message={actionError.message}
          requestId={actionError.requestId}
          action={
            uncertainRetry ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-sm primary"
                  disabled={busy}
                  onClick={() => void retryUncertain()}
                >
                  Retry same request
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setUncertainRetry(null)
                    setActionError(null)
                    void invalidateSessionData(true)
                  }}
                >
                  Refresh state
                </button>
              </div>
            ) : undefined
          }
        />
      )}

      {whatChanged.length > 0 && (
        <section className="what-changed" role="status" aria-label="Latest command outcome">
          <strong>What changed</strong>
          <ul>
            {whatChanged.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel stack-md" aria-labelledby="actions-heading">
        <div className="panel-head">
          <div>
            <h2 id="actions-heading">Operator workflow controls</h2>
            <p className="meta-line">
              Each command runs atomically under incident version {incident.version}.
            </p>
          </div>
          <button
            type="button"
            className="btn-sm"
            disabled={busy || detailQuery.isFetching}
            onClick={() => void invalidateSessionData(true)}
          >
            Refresh state
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={canDispatch ? 'pill primary' : 'pill'}
            disabled={busy || !canDispatch}
            onClick={handleDispatch}
          >
            {dispatchButtonText}
          </button>
          <button
            type="button"
            className={canRespond ? 'pill primary' : 'pill'}
            disabled={busy || !canRespond}
            onClick={() => handleTransition('responding', 'Mark responding')}
          >
            {busyLabel === 'Mark responding' ? 'Updating…' : 'Mark responding'}
          </button>
          <button
            type="button"
            className={canResolve ? 'pill primary' : 'pill'}
            disabled={busy || !canResolve}
            onClick={() => handleTransition('resolved', 'Resolve incident')}
          >
            {busyLabel === 'Resolve incident' ? 'Resolving…' : 'Resolve incident'}
          </button>
          <button
            type="button"
            className="danger-btn"
            disabled={busy || !canCancel}
            onClick={() => handleTransition('cancelled', 'Cancel incident')}
          >
            {busyLabel === 'Cancel incident' ? 'Cancelling…' : 'Cancel incident'}
          </button>
        </div>

        {!terminal && incident.status !== 'responding' && !canRespond && (
          <p className="meta-line">
            {!allAcknowledged
              ? 'To mark responding: deliver and acknowledge all required notifications, then dispatch to allocate resources.'
              : totalOutstanding > 0
                ? 'All notifications are acknowledged. Run Dispatch to allocate remaining units.'
                : 'Ready to mark responding.'}
          </p>
        )}
      </section>

      <section className="panel stack-md" aria-labelledby="notifications-heading">
        <div>
          <h2 id="notifications-heading">Department notifications</h2>
          <p className="meta-line">
            Simulated dispatch evaluates forward paths (HTTP to department endpoint); acknowledgment
            checks the return path (department endpoint to HTTP).
          </p>
        </div>
        <div className="notif-grid">
          {incident.notifications.map((notif) => (
            <NotificationCard
              key={notif.id}
              notification={notif}
              incidentStatus={incident.status}
              currentDepartment={deptMap.get(notif.department_id)}
              busy={busy}
              onAcknowledge={handleAck}
              onRetry={handleRetry}
            />
          ))}
        </div>
      </section>

      <section className="panel stack-md" aria-labelledby="resources-heading">
        <div>
          <h2 id="resources-heading">Resource allocation and shortages</h2>
          <p className="meta-line">
            Required units are locked and allocated only after department acknowledgment when the
            endpoint is currently reachable.
          </p>
        </div>
        <ResourceAllocationTable
          notifications={incident.notifications}
          allocations={incident.allocations}
          departments={departments}
          incidentStatus={incident.status}
          dispatchOutcomes={
            dispatchResult && dispatchResult.version === incident.version
              ? dispatchResult.resources
              : undefined
          }
        />
      </section>

      <section className="panel stack-md" aria-labelledby="timeline-heading">
        <div>
          <h2 id="timeline-heading">Incident event timeline</h2>
          <p className="meta-line">
            Ordered PostgreSQL event history ({incident.timeline.length} events recorded).
          </p>
        </div>
        <EventTimeline events={incident.timeline} />
      </section>
    </div>
  )
}

export function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>()
  usePageMeta(
    id ? `Incident ${shortId(id)}` : 'Incident detail',
    'Inspect RescueNet emergency classification, modeled delivery paths, resource allocations, and timeline.',
  )
  return (
    <>
      <section className="intro wrap">
        <h1 className="text-balance">Incident detail</h1>
        <p className="text-pretty">
          Manage notification dispatch, retries, return-path acknowledgments, resource allocations,
          and lifecycle transitions.
        </p>
        <SessionBar />
      </section>
      <div className="paper">
        <SessionGate
          heading="Start a demo session to inspect incidents"
          description="Incidents belong to isolated browser sessions stored in PostgreSQL."
        >
          {id ? (
            <IncidentDetailWorkspace incidentId={id} />
          ) : (
            <p className="wrap py-8">Missing ID.</p>
          )}
        </SessionGate>
      </div>
    </>
  )
}
