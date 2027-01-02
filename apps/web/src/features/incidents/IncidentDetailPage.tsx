import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { usePageMeta } from '../../app/usePageMeta'
import { NextActionCard, type NextActionSpec } from '../../components/NextActionCard'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForSeverity, toneForStatus } from '../../components/StatusBadge'
import { TermChipRow } from '../../components/TermChip'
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
  SHORTAGE_REASON_LABELS,
  formatSimTime,
  formatUtc,
  labelFor,
  shortId,
} from '../../lib/format'
import type { GlossaryTermKey } from '../../lib/glossary'
import { SessionBar } from '../session/SessionBar'
import { sKey, useSession } from '../session/SessionContext'
import { SessionGate } from '../session/SessionGate'
import { CancelIncidentDialog } from './CancelIncidentDialog'
import { EventTimeline } from './EventTimeline'
import { IdleNetwork } from './IdleNetwork'
import { IncidentNetworkView } from './IncidentNetworkView'
import { NotificationCard } from './NotificationCard'
import { ResourceAllocationTable } from './ResourceAllocationTable'
import { deriveIncidentNextStep } from './studioModel'

const LIFECYCLE_STAGES = [
  'reported',
  'classified',
  'dispatching',
  'responding',
  'resolved',
] as const

const INCIDENT_GLOSSARY_KEYS: readonly GlossaryTermKey[] = [
  'ICMP proxy',
  'OSPF',
  'Route cost',
  'VLAN',
]

function IncidentDetailWorkspace({ incidentId }: { incidentId: string }) {
  const { session, command, commandBusy, handleAuthError, invalidateSessionData } = useSession()

  const busyRef = useRef(false)
  const [busyLabel, setBusyLabel] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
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
  ): Promise<boolean> {
    if (!session || busyRef.current) return false
    busyRef.current = true
    setBusyLabel(label)
    setActionError(null)

    try {
      await command(slot, body, execute)
      return true
    } catch (err) {
      if (handleAuthError(err)) return false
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
      return false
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
          message="Fetching classification, notification delivery traces, allocations, and timeline."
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
              ? 'This incident ID does not belong to your active session or was cleared by reset.'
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
  const sevStyle = toneForSeverity(incident.severity)
  const stStyle = toneForStatus(incident.status)
  const step = deriveIncidentNextStep(incident, departments)
  const busy = busyLabel !== null || commandBusy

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
        const delivered = result.delivery_attempts
          .filter((attempt) => attempt.status === 'delivered')
          .map((attempt) => labelFor(DEPARTMENT_NAMES, attempt.department_id))
        if (delivered.length) changes.push(`Message delivered to ${delivered.join(', ')}.`)
        for (const attempt of result.delivery_attempts) {
          if (attempt.status !== 'delivered') {
            changes.push(`${labelFor(DEPARTMENT_NAMES, attempt.department_id)}: ${attempt.status}.`)
          }
        }
        const waiting = result.resources
          .filter((r) => r.shortage_reason === 'notification_not_acknowledged')
          .map((r) => labelFor(DEPARTMENT_NAMES, r.department_id))
        if (waiting.length) changes.push(`Waiting for a reply from ${waiting.join(', ')} before reserving units.`)
        for (const r of result.resources) {
          if (r.newly_allocated_units > 0) {
            changes.push(
              `Allocated ${r.newly_allocated_units} ${r.resource_kind.replaceAll('_', ' ')} to ${labelFor(DEPARTMENT_NAMES, r.department_id)}.`,
            )
          }
          if (r.shortage_reason && r.shortage_reason !== 'notification_not_acknowledged') {
            changes.push(
              `${labelFor(DEPARTMENT_NAMES, r.department_id)}: ${SHORTAGE_REASON_LABELS[r.shortage_reason]}`,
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

  async function handleTransition(
    target: 'responding' | 'resolved' | 'cancelled',
    label: string,
  ): Promise<boolean> {
    if (!session) return false
    const body = { expected_version: incident.version, target }
    return runSerialized(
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
          ...((target === 'resolved' || target === 'cancelled') && step.activeUnits > 0
            ? ['All active allocated resource units were released once.']
            : []),
        ])
      },
    )
  }

  function buildPrimaryAction(): NextActionSpec {
    switch (step.primaryKind) {
      case 'dispatch':
        return {
          label: busyLabel === 'Dispatch' ? 'Dispatching…' : step.primaryLabel,
          disabled: busy,
          onClick: handleDispatch,
        }
      case 'allocate':
        return {
          label: busyLabel === 'Dispatch' ? 'Allocating…' : step.primaryLabel,
          disabled: busy,
          onClick: handleDispatch,
        }
      case 'retry':
        return {
          label: step.primaryLabel,
          disabled: busy || !step.targetNotification,
          onClick: () => step.targetNotification && handleRetry(step.targetNotification),
        }
      case 'ack':
        return {
          label: step.primaryLabel,
          disabled: busy || !step.targetNotification,
          onClick: () => step.targetNotification && handleAck(step.targetNotification),
        }
      case 'respond':
        return {
          label: busyLabel === 'Mark units responding' ? 'Updating…' : step.primaryLabel,
          disabled: busy,
          onClick: () => void handleTransition('responding', 'Mark units responding'),
        }
      case 'resolve':
        return {
          label: busyLabel === 'Resolve emergency' ? 'Resolving…' : step.primaryLabel,
          disabled: busy,
          onClick: () => void handleTransition('resolved', 'Resolve emergency'),
        }
      case 'cancel':
        return {
          label: busyLabel === 'Cancel incident' ? 'Cancelling…' : step.primaryLabel,
          disabled: busy,
          onClick: () => setCancelOpen(true),
        }
      case 'network': {
        const repair = new URLSearchParams({ panel: 'repair', incident: incident.id })
        for (const id of topologyQuery.data?.disabled_links ?? []) repair.append('focus', id)
        return { label: step.primaryLabel, to: `/network?${repair}` }
      }
      case 'command':
        return { label: step.primaryLabel, to: '/command' }
      case 'analytics':
        return { label: step.primaryLabel, to: '/analytics' }
    }
  }

  const activeStageIndex = LIFECYCLE_STAGES.indexOf(
    incident.status as (typeof LIFECYCLE_STAGES)[number],
  )
  const flags = [
    incident.immediate_danger && 'Immediate danger',
    incident.hazard_active && 'Active hazard',
    incident.infrastructure_blocked && 'Blocked infrastructure',
  ].filter(Boolean) as string[]

  const secondaryFooter =
    !step.terminal && step.shortDepts.length > 0
      ? 'Responding needs every acknowledgment and all required units reserved.'
      : undefined

  return (
    <div className="wrap incident-workspace stack-lg tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="btn-sm btn-link btn-ghost" to="/command">
          Back to command center
        </Link>
        {topologyQuery.data && (
          <details className="fact-disclosure">
            <summary>Session topology facts</summary>
            <p className="meta-line">
              Current session topology rev {topologyQuery.data.topology_revision} · Disabled links:{' '}
              {topologyQuery.data.disabled_links.length}
            </p>
          </details>
        )}
      </div>

      <NextActionCard
        busy={busy || (cancelOpen && step.terminal)}
        id="actions-heading"
        className="incident-controls"
        heading={step.terminal ? 'Incident closed' : 'Next action'}
        phaseLabel={step.phaseLabel}
        phaseTone={step.phaseTone}
        phaseGlyph={step.phaseGlyph}
        summary={step.summary}
        primaryAction={buildPrimaryAction()}
        footerNote={secondaryFooter}
        secondaryActions={
          <>
            {!step.terminal && step.canAllocateConfirmed && (
              <button
                type="button"
                className="btn-sm btn-secondary"
                disabled={busy}
                onClick={handleDispatch}
              >
                Allocate confirmed units
              </button>
            )}
            {!step.terminal && step.shortDepts.length > 0 && (
              <>
                <button
                  type="button"
                  className="btn-sm btn-secondary"
                  disabled={busy}
                  onClick={handleDispatch}
                >
                  Allocate required resources
                </button>
                <button type="button" className="btn-sm" disabled>
                  Mark units responding
                </button>
              </>
            )}
            <button
              type="button"
              className="btn-sm btn-ghost"
              disabled={busy || detailQuery.isFetching}
              onClick={() => void invalidateSessionData(true)}
            >
              Refresh state
            </button>
            {!step.terminal && step.primaryKind !== 'cancel' && (
              <button
                type="button"
                className="btn-sm btn-danger-outline"
                disabled={busy}
                onClick={() => setCancelOpen(true)}
              >
                Cancel incident
              </button>
            )}
          </>
        }
      />

      {actionError && (
        <StateNotice
          kind="error"
          title={actionError.title}
          message={actionError.message}
          requestId={actionError.requestId}
        />
      )}

      {whatChanged.length > 0 && (
        <StateNotice
          key={incident.version}
          kind="success"
          title="What changed"
          message={whatChanged[0]}
          items={whatChanged.slice(1)}
        />
      )}

      <TermChipRow terms={INCIDENT_GLOSSARY_KEYS} />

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
          <details className="fact-disclosure">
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

      <section className="panel stack-md" aria-labelledby="notifications-heading">
        <div>
          <h2 id="notifications-heading">Department notifications</h2>
          <p className="meta-line">
            Delivery checks the route from HTTP. Acknowledgment checks the return path.
          </p>
        </div>
        <div className="notif-grid">
          {incident.notifications.map((notif) => (
            <NotificationCard
              key={notif.id}
              notification={notif}
              incidentStatus={incident.status}
              currentDepartment={departments.find((d) => d.id === notif.department_id)}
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
            Units allocate after acknowledgment when the department endpoint is reachable.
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

      {step.terminal ? (
        <IdleNetwork key={incident.id} hasHistory incidentId={incident.id} disabledCount={topologyQuery.data?.disabled_links.length} />
      ) : (
        <IncidentNetworkView incidentId={incident.id} playbackRequest={playbackRequest} />
      )}

      <section className="panel stack-md" aria-labelledby="timeline-heading">
        <div>
          <h2 id="timeline-heading">Incident event timeline</h2>
          <p className="meta-line">Open any event to inspect its UTC record time and payload.</p>
        </div>
        <EventTimeline events={incident.timeline} />
      </section>

      <CancelIncidentDialog
        open={cancelOpen}
        activeUnits={step.activeUnits}
        busy={busyLabel === 'Cancel incident'}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => {
          void handleTransition('cancelled', 'Cancel incident').then((ok) => {
            if (ok) setCancelOpen(false)
          })
        }}
      />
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
          Follow the next action. Use the clock buttons to model delays between steps.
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
