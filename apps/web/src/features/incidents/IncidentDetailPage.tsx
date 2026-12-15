import { useQuery } from '@tanstack/react-query'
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
  RESOURCE_LABELS,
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
import { IncidentNetworkView } from './IncidentNetworkView'

const LIFECYCLE_STAGES = [
  'reported',
  'classified',
  'dispatching',
  'responding',
  'resolved',
] as const

function IncidentDetailWorkspace({ incidentId }: { incidentId: string }) {
  const { session, command, commandBusy, handleAuthError, invalidateSessionData } = useSession()

  const busyRef = useRef(false)
  const [busyLabel, setBusyLabel] = useState<string | null>(null)
  const [actionError, setActionError] = useState<{
    title: string
    message: string
    requestId?: string | null
  } | null>(null)
  const [whatChanged, setWhatChanged] = useState<string[]>([])
  const [dispatchResult, setDispatchResult] = useState<DispatchResult | null>(null)
  const [playbackRequest, setPlaybackRequest] = useState(0)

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

    try {
      await command(slot, body, execute)
    } catch (err) {
      if (handleAuthError(err)) return
      if (err instanceof ApiError && err.code === 'stale_version') {
        await invalidateSessionData()
        setActionError({ title: 'Incident version changed', message: err.message })
      } else {
        await invalidateSessionData()
        setActionError({
          title: err instanceof ApiError && err.isUncertain() ? label : `${label} rejected`,
          message: describeApiError(err),
        })
      }
    } finally {
      busyRef.current = false
      setBusyLabel(null)
    }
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
  function outstanding(n: Notification) {
    const required = Object.values(n.required_resources)[0] ?? 0
    return Math.max(0, required - (activeAllocatedByDept.get(n.department_id) ?? 0))
  }
  const totalOutstanding = terminal
    ? 0
    : incident.notifications.reduce((sum, n) => sum + outstanding(n), 0)

  const initial = incident.status === 'classified' || hasPending
  const waiting = incident.notifications.filter((n) => n.status !== 'acknowledged')
  const name = (n: Notification) => labelFor(DEPARTMENT_NAMES, n.department_id)
  const reachable = (n: Notification) =>
    deptMap.get(n.department_id)?.reachability !== 'modeled_unreachable'
  const delivered = waiting.find((n) => n.status === 'delivered' && reachable(n))
  const failed = waiting.find((n) => n.status === 'blocked' || n.status === 'unreachable')
  const needed = incident.notifications.filter(
    (n) => n.status === 'acknowledged' && outstanding(n) > 0,
  )
  const offline = [...waiting, ...needed].filter((n) => !reachable(n))
  const short = needed.filter((n) => {
    const dept = deptMap.get(n.department_id)
    return dept && reachable(n) && dept.available < outstanding(n)
  })
  const released = incident.allocations
    .filter((a) => a.status === 'released')
    .map(
      (a) =>
        `${labelFor(DEPARTMENT_NAMES, a.department_id)} · ${a.units} ${labelFor(RESOURCE_LABELS, a.resource_kind)}`,
    )
  const canDispatch =
    !terminal && incident.status !== 'responding' && (initial || needed.length > 0)
  const canRespond = incident.status === 'dispatching' && allAcknowledged && totalOutstanding === 0
  const canResolve = incident.status === 'responding'
  const busy = busyLabel !== null || commandBusy

  const dispatchButtonText =
    busyLabel === 'Dispatch'
      ? initial
        ? 'Dispatching…'
        : 'Allocating…'
      : initial
        ? 'Send emergency notifications'
        : 'Allocate required resources'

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
        if (result.delivery_attempts.length > 0) setPlaybackRequest((value) => value + 1)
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
        setPlaybackRequest((value) => value + 1)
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
        setPlaybackRequest((value) => value + 1)
        setWhatChanged([
          `${deptName} retry #${result.attempt_count} at topology rev ${result.topology_revision}: ${result.status}.`,
          result.reason === 'modeled_route_permitted'
            ? 'The route is open. Confirm the reply from the department.'
            : result.reason.replaceAll('_', ' '),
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
          ...((target === 'resolved' || target === 'cancelled') && activeAllocatedByDept.size > 0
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
    <div className="wrap incident-workspace stack-lg tabular-nums">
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

      <div className="incident-workflow-grid">
        <section
          className="panel stack-md incident-summary"
          aria-labelledby="incident-summary-heading"
        >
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
                Affected {incident.affected_count} ·{' '}
                {flags.length > 0 ? flags.join(', ') : 'No risk flags'}
              </p>
            </div>
            <details>
              <summary>Incident ID and times</summary>
              <div className="sim-times-box">
                <span>
                  {incident.id} · Version {incident.version}
                </span>
                <span>Reported sim: {formatSimTime(incident.reported_sim_s)}</span>
                <span>Responded sim: {formatSimTime(incident.responded_sim_s)}</span>
                <span>Resolved sim: {formatSimTime(incident.resolved_sim_s)}</span>
                <span>Created: {formatUtc(incident.created_at)}</span>
              </div>
            </details>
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

        <section className="panel stack-md incident-controls" aria-labelledby="actions-heading">
          <div className="panel-head">
            <div>
              <h2 id="actions-heading">{terminal ? 'Incident closed' : 'Next action'}</h2>
              <p className="next-message" role="status">
                {terminal
                  ? released.length
                    ? `Released · ${released.join(', ')}`
                    : 'No units were reserved.'
                  : initial
                    ? 'The report was classified automatically. Send a message to each required department.'
                    : canResolve
                      ? 'Units are responding. Resolve when the exercise ends to release them.'
                      : canRespond
                        ? 'Every department confirmed receipt and all units are reserved. Send the units out.'
                        : waiting.length
                          ? `Waiting for ${waiting.map(name).join(', ')}. Confirm each reply, then allocate units.`
                          : `All departments confirmed receipt. Reserve the remaining ${totalOutstanding} units before marking them responding.`}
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

          {terminal ? (
            <Link className="inline-link" to="/analytics">
              Review session analytics
            </Link>
          ) : (
            <>
              {!initial && offline.length > 0 && (
                <p>
                  No route to {offline.map(name).join(', ')}.{' '}
                  <Link className="inline-link" to="/network">
                    Restore a disabled link
                  </Link>{' '}
                  and return here to continue.
                </p>
              )}
              {failed && (
                <p>
                  {name(failed)} delivery {failed.status}.{' '}
                  {failed.attempt_count >= 5
                    ? 'All five attempts were used. Cancel this incident to close it.'
                    : 'Check the route, then retry delivery in Department notifications below.'}
                </p>
              )}
              {short.length > 0 && (
                <p>
                  Too few free units at {short.map(name).join(', ')}.{' '}
                  <Link className="inline-link" to="/command">
                    Check other incidents
                  </Link>{' '}
                  and resolve a finished response to free units. Then allocate again.
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                {!delivered && failed && reachable(failed) && failed.attempt_count < 5 && (
                  <button
                    type="button"
                    className="pill primary"
                    disabled={busy}
                    onClick={() => handleRetry(failed)}
                  >
                    Retry delivery to {name(failed)}
                  </button>
                )}
                {delivered && (
                  <button
                    type="button"
                    className="pill primary"
                    disabled={busy}
                    onClick={() => handleAck(delivered)}
                  >
                    Confirm receipt from {name(delivered)}
                  </button>
                )}
                {canDispatch && (
                  <button
                    type="button"
                    className={
                      (allAcknowledged || initial) && !offline.length && !short.length
                        ? 'pill primary'
                        : 'btn-sm'
                    }
                    disabled={busy}
                    onClick={handleDispatch}
                  >
                    {!initial && !allAcknowledged && !busy
                      ? 'Allocate confirmed units'
                      : dispatchButtonText}
                  </button>
                )}
                <button
                  type="button"
                  className={canRespond ? 'pill primary' : 'pill'}
                  disabled={busy || !canRespond}
                  onClick={() => handleTransition('responding', 'Mark units responding')}
                >
                  {busyLabel === 'Mark units responding' ? 'Updating…' : 'Mark units responding'}
                </button>
                <button
                  type="button"
                  className={canResolve ? 'pill primary' : 'pill'}
                  disabled={busy || !canResolve}
                  onClick={() => handleTransition('resolved', 'Resolve emergency')}
                >
                  {busyLabel === 'Resolve emergency' ? 'Resolving…' : 'Resolve emergency'}
                </button>
                <button
                  type="button"
                  className="danger-btn"
                  disabled={busy}
                  onClick={() => handleTransition('cancelled', 'Cancel incident')}
                >
                  {busyLabel === 'Cancel incident' ? 'Cancelling…' : 'Cancel incident'}
                </button>
              </div>

              {!canResolve && (
                <p className="meta-line">
                  Responding requires every acknowledgment and all requested units. Resolve becomes
                  available once units are responding.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <IncidentNetworkView incidentId={incident.id} playbackRequest={playbackRequest} />

      {actionError && (
        <StateNotice
          kind="error"
          title={actionError.title}
          message={actionError.message}
          requestId={actionError.requestId}
        />
      )}

      {whatChanged.length > 0 && (
        <section
          key={incident.version}
          className="what-changed"
          role="status"
          aria-label="Latest command outcome"
        >
          <strong>What changed</strong>
          <ul>
            {whatChanged.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel stack-md" aria-labelledby="notifications-heading">
        <div>
          <h2 id="notifications-heading">Department notifications</h2>
          <p className="meta-line">
            Delivery checks the route from the HTTP server. Acknowledgment checks whether a reply
            can get back.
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
            Simulation time advances with the clock buttons. Open an event for the real time it was
            recorded.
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
      <section className="intro wrap incident-intro">
        <h1 className="text-balance">Incident detail</h1>
        <p className="text-pretty">
          Follow the next action. Use the clock buttons to simulate delays between actions.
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
