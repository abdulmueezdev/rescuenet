import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { usePageMeta } from '../../app/usePageMeta'
import { NextActionCard } from '../../components/NextActionCard'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForSeverity, toneForStatus } from '../../components/StatusBadge'
import { TermChipRow } from '../../components/TermChip'
import {
  type IncidentDetail,
  type IncidentStatus,
  type ScenarioName,
  type Severity,
  describeApiError,
  generateIncident,
  getAnalytics,
  getTopologyState,
  listDepartments,
  listEvents,
  listIncidents,
} from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  EVENT_TYPE_LABELS,
  INCIDENT_TYPE_LABELS,
  SCENARIO_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  formatSimTime,
  formatUtc,
  labelFor,
  shortId,
} from '../../lib/format'
import { PRIMARY_GLOSSARY_KEYS } from '../../lib/glossary'
import { DepartmentStatusList } from '../departments/DepartmentStatusList'
import { SessionBar } from '../session/SessionBar'
import { sKey, useSession } from '../session/SessionContext'
import { SessionGate } from '../session/SessionGate'
import { IdleNetwork } from './IdleNetwork'
import { IncidentNetworkView } from './IncidentNetworkView'
import { ReportIncidentDialog } from './ReportIncidentDialog'
import { deriveCommandNextStep } from './studioModel'

const SCENARIO_LIST: readonly { key: ScenarioName; note: string }[] = [
  { key: 'medical_small', note: 'Low severity · Hospital' },
  { key: 'fire_multi', note: 'Critical · Fire, Rescue, Hospital' },
  { key: 'security', note: 'High · Police and Hospital' },
  { key: 'disaster_critical', note: 'Critical · All 4 departments' },
]

function CommandWorkspace() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { session, command, commandBusy, handleAuthError, invalidateSessionData } = useSession()
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | ''>('')
  const [severityFilter, setSeverityFilter] = useState<Severity | ''>('')
  const [reportOpen, setReportOpen] = useState(false)
  const [busyScenario, setBusyScenario] = useState<ScenarioName | null>(null)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [lastGenerated, setLastGenerated] = useState<IncidentDetail | null>(null)

  const sid = session?.id

  useEffect(() => {
    if (!sid || searchParams.get('intent') !== 'report') return
    setReportOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('intent')
    setSearchParams(next, { replace: true })
  }, [sid, searchParams, setSearchParams])

  const incidentsQuery = useQuery({
    queryKey: sKey(sid, 'incidents', statusFilter, severityFilter),
    queryFn: ({ signal }) =>
      listIncidents({ limit: 50, status: statusFilter, severity: severityFilter }, signal),
    enabled: Boolean(sid),
  })

  const departmentsQuery = useQuery({
    queryKey: sKey(sid, 'departments'),
    queryFn: ({ signal }) => listDepartments(signal),
    enabled: Boolean(sid),
  })

  const eventsQuery = useQuery({
    queryKey: sKey(sid, 'events'),
    queryFn: ({ signal }) => listEvents({ limit: 25 }, signal),
    enabled: Boolean(sid),
  })

  const topologyQuery = useQuery({
    queryKey: sKey(sid, 'topology-state'),
    queryFn: ({ signal }) => getTopologyState(signal),
    enabled: Boolean(sid),
  })

  const analyticsQuery = useQuery({
    queryKey: sKey(sid, 'analytics-summary'),
    queryFn: ({ signal }) => getAnalytics({}, signal),
    enabled: Boolean(sid),
  })

  useEffect(() => {
    for (const err of [
      incidentsQuery.error,
      departmentsQuery.error,
      eventsQuery.error,
      topologyQuery.error,
      analyticsQuery.error,
    ]) {
      if (err) handleAuthError(err)
    }
  }, [
    incidentsQuery.error,
    departmentsQuery.error,
    eventsQuery.error,
    topologyQuery.error,
    analyticsQuery.error,
    handleAuthError,
  ])

  async function handleGenerate(scenario: ScenarioName) {
    if (!session || busyScenario) return
    setGenerateError(null)
    setBusyScenario(scenario)
    const slot = `incident:generate:${scenario}`
    const body = { scenario }
    try {
      const created = await command(slot, body, (key) =>
        generateIncident(body, session.csrf_token, key),
      )
      setLastGenerated(created)
    } catch (err) {
      if (handleAuthError(err)) return
      setGenerateError(describeApiError(err))
    } finally {
      setBusyScenario(null)
    }
  }

  const disabledLinks = topologyQuery.data?.disabled_links ?? []
  const incidentCounts = analyticsQuery.data?.incidents
  const activeCount = incidentCounts
    ? incidentCounts.total - incidentCounts.resolved_count - incidentCounts.cancelled_count
    : null
  const recentEvents = eventsQuery.data ? [...eventsQuery.data.items].reverse().slice(0, 12) : []
  const filtered = Boolean(statusFilter || severityFilter)
  const unfilteredItems = filtered ? [] : (incidentsQuery.data?.items ?? [])
  const cmdStep = deriveCommandNextStep(
    unfilteredItems,
    disabledLinks,
    incidentCounts?.total ?? null,
  )

  const primaryAction =
    cmdStep.primaryKind === 'report' || filtered
      ? {
          label: cmdStep.primaryLabel,
          onClick: () => setReportOpen(true),
          disabled: commandBusy,
        }
      : {
          label: cmdStep.primaryLabel,
          to: cmdStep.primaryTo,
        }

  return (
    <div className="wrap command-workspace stack-lg">
      <NextActionCard
        busy={commandBusy || incidentsQuery.isPending}
        reportOpen={reportOpen}
        heading="Next action"
        phaseLabel={incidentsQuery.isPending ? 'LOADING' : cmdStep.phaseLabel}
        phaseTone={incidentsQuery.isPending ? 'neutral' : cmdStep.phaseTone}
        phaseGlyph={incidentsQuery.isPending ? 'clock' : cmdStep.phaseGlyph}
        summary={
          incidentsQuery.isPending
            ? 'Loading session incidents to suggest your next step.'
            : cmdStep.summary
        }
        primaryAction={
          incidentsQuery.isPending
            ? { label: 'Next: Report emergency →', onClick: () => setReportOpen(true) }
            : primaryAction
        }
        secondaryActions={
          <>
            {!incidentsQuery.isPending && cmdStep.primaryKind !== 'report' && !filtered && (
              <button
                type="button"
                className="btn-sm btn-secondary"
                onClick={() => setReportOpen(true)}
              >
                Report emergency
              </button>
            )}
            <button
              type="button"
              className="btn-sm btn-ghost"
              onClick={() => void invalidateSessionData(true)}
              disabled={incidentsQuery.isFetching}
            >
              {incidentsQuery.isFetching ? 'Refreshing…' : 'Refresh data'}
            </button>
            {(filtered || cmdStep.primaryKind !== 'analytics') && <Link className="btn-sm btn-link btn-ghost" to="/analytics">
              View analytics
            </Link>}
          </>
        }
      />

      <div className="command-meta-row">
        {analyticsQuery.isSuccess && incidentCounts && (
          <section className="cohort-pills tabular-nums" aria-label="Session incident counts">
            <span>Open or active: {activeCount}</span>
            <span>Resolved: {incidentCounts.resolved_count}</span>
            <span>Cancelled: {incidentCounts.cancelled_count}</span>
            <span>Disabled links: {disabledLinks.length}</span>
          </section>
        )}
        <TermChipRow terms={PRIMARY_GLOSSARY_KEYS} />
      </div>

      {disabledLinks.length > 0 && (
        <StateNotice
          kind="warning"
          title="Network disruption active"
          message={`Disabled links: ${disabledLinks.join(', ')}. Notifications may take a backup path or fail.`}
          action={
            <Link className="btn-link" to="/network">
              Manage network links
            </Link>
          }
        />
      )}

      {lastGenerated && (
        <StateNotice
          kind="success"
          title={`Scenario created: ${labelFor(SCENARIO_LABELS, lastGenerated.scenario ?? '')}`}
          message={`Classified as ${labelFor(SEVERITY_LABELS, lastGenerated.severity)} (score ${lastGenerated.score} / 11) with ${lastGenerated.notifications.length} pending notifications.`}
          action={
            <Link className="btn-link" to={`/incidents/${lastGenerated.id}`}>
              Open generated incident
            </Link>
          }
        />
      )}

      <section className="panel stack-sm" aria-labelledby="scenarios-heading">
        <div className="panel-head">
          <div>
            <h2 id="scenarios-heading">Seeded training scenarios</h2>
            <p className="meta-line">Pick a scenario, then open it to notify each team.</p>
          </div>
        </div>
        {generateError && (
          <StateNotice kind="error" title="Scenario submission" message={generateError} />
        )}
        <div className="scenario-grid">
          {SCENARIO_LIST.map((item) => (
            <button
              key={item.key}
              type="button"
              className="scenario-btn"
              disabled={busyScenario !== null || commandBusy}
              onClick={() => void handleGenerate(item.key)}
            >
              <strong>
                {busyScenario === item.key
                  ? `Generating ${labelFor(SCENARIO_LABELS, item.key)}…`
                  : `Generate ${labelFor(SCENARIO_LABELS, item.key)}`}
              </strong>
              <span>{item.note}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="command-grid">
        <section className="panel stack-md command-queue" aria-labelledby="queue-heading">
          <div className="panel-head">
            <div>
              <h2 id="queue-heading">Incident queue</h2>
              <p className="meta-line">Incidents in this browser session, newest first.</p>
            </div>
            <div className="filter-row">
              <div className="field-inline">
                <label htmlFor="queue-status-filter">Status</label>
                <select
                  id="queue-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | '')}
                >
                  <option value="">All statuses</option>
                  {(
                    ['classified', 'dispatching', 'responding', 'resolved', 'cancelled'] as const
                  ).map((st) => (
                    <option key={st} value={st}>
                      {labelFor(STATUS_LABELS, st)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-inline">
                <label htmlFor="queue-severity-filter">Severity</label>
                <select
                  id="queue-severity-filter"
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as Severity | '')}
                >
                  <option value="">All severities</option>
                  {(['critical', 'high', 'medium', 'low'] as const).map((sev) => (
                    <option key={sev} value={sev}>
                      {labelFor(SEVERITY_LABELS, sev)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {incidentsQuery.isPending ? (
            <StateNotice
              kind="loading"
              title="Loading incident queue"
              message="Fetching session incidents."
            />
          ) : incidentsQuery.isError ? (
            <StateNotice
              kind="error"
              title="Could not load incident queue"
              message={describeApiError(incidentsQuery.error)}
              action={
                <button type="button" onClick={() => void incidentsQuery.refetch()}>
                  Retry
                </button>
              }
            />
          ) : incidentsQuery.data.items.length === 0 ? (
            <StateNotice
              kind="empty"
              title={
                filtered ? 'No incidents match these filters' : 'No incidents in this session yet'
              }
              message={
                filtered
                  ? 'Clear the status or severity filter to view all incidents.'
                  : 'Use the Next action card above to report an emergency or pick a scenario.'
              }
              action={
                filtered ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('')
                      setSeverityFilter('')
                    }}
                  >
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <ul className="queue-list tabular-nums">
              {incidentsQuery.data.items.map((item) => {
                const sevStyle = toneForSeverity(item.severity)
                const stStyle = toneForStatus(item.status)
                return (
                  <li key={item.id} className="queue-item">
                    <div className="queue-item-main">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          label={labelFor(SEVERITY_LABELS, item.severity)}
                          tone={sevStyle.tone}
                          glyph={sevStyle.glyph}
                        />
                        <StatusBadge
                          label={labelFor(STATUS_LABELS, item.status)}
                          tone={stStyle.tone}
                          glyph={stStyle.glyph}
                        />
                        {item.scenario && (
                          <span className="scenario-tag">
                            {labelFor(SCENARIO_LABELS, item.scenario)}
                          </span>
                        )}
                      </div>
                      <h3>
                        {labelFor(INCIDENT_TYPE_LABELS, item.type)} at{' '}
                        {labelFor(DEPARTMENT_NAMES, item.site)}
                      </h3>
                      <p className="meta-line">
                        Score {item.score} / 11 · Affected {item.affected_count} · Reported sim{' '}
                        {formatSimTime(item.reported_sim_s)}
                      </p>
                      {item.description && (
                        <p className="queue-desc text-pretty">{item.description}</p>
                      )}
                    </div>
                    <div className="queue-item-action">
                      <Link className="btn-link btn-secondary" to={`/incidents/${item.id}`}>
                        Open incident
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section
          className="panel stack-md command-departments"
          aria-labelledby="dept-pools-heading"
        >
          <div>
            <h2 id="dept-pools-heading">Departments and pools</h2>
            <p className="meta-line">Available units and modeled reachability per department.</p>
          </div>
          {departmentsQuery.isPending ? (
            <StateNotice
              kind="loading"
              title="Loading department status"
              message="Reading capacities and reachability."
            />
          ) : departmentsQuery.isError ? (
            <StateNotice
              kind="error"
              title="Could not load departments"
              message={describeApiError(departmentsQuery.error)}
              action={
                <button type="button" onClick={() => void departmentsQuery.refetch()}>
                  Retry
                </button>
              }
            />
          ) : (
            <DepartmentStatusList departments={departmentsQuery.data} compact />
          )}
        </section>

        <section className="panel stack-md command-activity" aria-labelledby="events-heading">
          <div>
            <h2 id="events-heading">Recent session activity</h2>
            <p className="meta-line">Session events in recorded order.</p>
          </div>
          {eventsQuery.isPending ? (
            <StateNotice
              kind="loading"
              title="Loading event log"
              message="Fetching recorded simulation events."
            />
          ) : eventsQuery.isError ? (
            <StateNotice
              kind="error"
              title="Could not load event log"
              message={describeApiError(eventsQuery.error)}
              action={
                <button type="button" onClick={() => void eventsQuery.refetch()}>
                  Retry
                </button>
              }
            />
          ) : recentEvents.length === 0 ? (
            <StateNotice
              kind="empty"
              title="No activity recorded yet"
              message="Incident actions, clock steps, and link changes appear here in order."
            />
          ) : (
            <ul className="event-feed tabular-nums">
              {recentEvents.map((ev) => (
                <li key={ev.id} className="event-feed-item">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>
                      #{ev.event_seq} {labelFor(EVENT_TYPE_LABELS, ev.event_type)}
                    </strong>
                    <span className="meta-line">{formatUtc(ev.created_at)}</span>
                  </div>
                  {ev.incident_id && (
                    <Link className="inline-link" to={`/incidents/${ev.incident_id}`}>
                      Inspect incident {shortId(ev.incident_id)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {activeCount === 0 ? (
        <IdleNetwork
          key={incidentCounts?.total}
          hasHistory={Boolean(incidentCounts?.total)}
          disabledCount={topologyQuery.data?.disabled_links.length}
        />
      ) : activeCount !== null && <IncidentNetworkView />}

      <ReportIncidentDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onCreated={(created) => navigate(`/incidents/${created.id}`)}
      />
    </div>
  )
}

export function CommandCenterPage() {
  usePageMeta(
    'Command center',
    'Operate isolated RescueNet classroom incidents, dispatch notifications, allocate pools, and step simulated time.',
  )
  return (
    <>
      <section className="intro wrap command-intro">
        <h1 className="text-balance">Command center</h1>
        <p className="text-pretty">
          Follow the next action to report, notify, and dispatch teams in this session.
        </p>
        <SessionBar />
      </section>
      <div className="paper">
        <SessionGate
          heading="Start an isolated emergency simulation session"
          description="Only this browser sees your practice incidents and link failures. No real alerts are sent."
        >
          <CommandWorkspace />
        </SessionGate>
      </div>
    </>
  )
}
