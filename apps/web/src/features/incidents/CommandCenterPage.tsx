import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { usePageMeta } from '../../app/usePageMeta'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForSeverity, toneForStatus } from '../../components/StatusBadge'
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
import { DepartmentStatusList } from '../departments/DepartmentStatusList'
import { SessionBar } from '../session/SessionBar'
import { sKey, useSession } from '../session/SessionContext'
import { SessionGate } from '../session/SessionGate'
import { ReportIncidentDialog } from './ReportIncidentDialog'

const SCENARIO_LIST: readonly { key: ScenarioName; note: string }[] = [
  { key: 'medical_small', note: 'Low severity · Hospital' },
  { key: 'fire_multi', note: 'Critical · Fire, Rescue, Hospital' },
  { key: 'security', note: 'High · Police and Hospital' },
  { key: 'disaster_critical', note: 'Critical · All 4 departments' },
]

function CommandWorkspace() {
  const navigate = useNavigate()
  const { session, acquireKey, settleKey, handleAuthError, invalidateSessionData } = useSession()
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | ''>('')
  const [severityFilter, setSeverityFilter] = useState<Severity | ''>('')
  const [reportOpen, setReportOpen] = useState(false)
  const [busyScenario, setBusyScenario] = useState<ScenarioName | null>(null)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [lastGenerated, setLastGenerated] = useState<IncidentDetail | null>(null)

  const sid = session?.id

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
    const { key } = acquireKey(slot, body)
    try {
      const created = await generateIncident(body, session.csrf_token, key)
      settleKey(slot)
      await invalidateSessionData(true)
      setLastGenerated(created)
    } catch (err) {
      if (handleAuthError(err)) return
      settleKey(slot)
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

  return (
    <div className="wrap py-8 stack-lg">
      <div className="command-toolbar">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="pill primary" onClick={() => setReportOpen(true)}>
            Report emergency
          </button>
          <button
            type="button"
            onClick={() => void invalidateSessionData(true)}
            disabled={incidentsQuery.isFetching}
          >
            {incidentsQuery.isFetching ? 'Refreshing…' : 'Refresh data'}
          </button>
          <Link className="btn-link" to="/analytics">
            View analytics
          </Link>
        </div>
        {analyticsQuery.isSuccess && incidentCounts && (
          <section className="cohort-pills tabular-nums" aria-label="Session incident counts">
            <span>Open or active: {activeCount}</span>
            <span>Resolved: {incidentCounts.resolved_count}</span>
            <span>Cancelled: {incidentCounts.cancelled_count}</span>
            <span>Disabled links: {disabledLinks.length}</span>
          </section>
        )}
      </div>

      {disabledLinks.length > 0 && (
        <StateNotice
          kind="warning"
          title="Network disruption active"
          message={`Disabled links in topology revision ${topologyQuery.data?.topology_revision}: ${disabledLinks.join(', ')}. Modeled notifications may route over backup links or fail.`}
          action={
            <Link className="btn-link" to="/network">
              Manage network links
            </Link>
          }
        />
      )}

      {lastGenerated && (
        <StateNotice
          kind="info"
          title={`Scenario created: ${labelFor(SCENARIO_LABELS, lastGenerated.scenario ?? '')}`}
          message={`Classified as ${labelFor(SEVERITY_LABELS, lastGenerated.severity)} (score ${lastGenerated.score} / 11) with ${lastGenerated.notifications.length} pending department notifications.`}
          action={
            <Link className="btn-link primary" to={`/incidents/${lastGenerated.id}`}>
              Open generated incident
            </Link>
          }
        />
      )}

      <section className="panel" aria-labelledby="scenarios-heading">
        <div className="panel-head">
          <div>
            <h2 id="scenarios-heading">Seeded training scenarios</h2>
            <p className="meta-line">
              Generate deterministic backend scenarios for classroom walkthroughs.
            </p>
          </div>
        </div>
        {generateError && (
          <StateNotice kind="error" title="Scenario generation failed" message={generateError} />
        )}
        <div className="scenario-grid">
          {SCENARIO_LIST.map((item) => (
            <button
              key={item.key}
              type="button"
              className="scenario-btn"
              disabled={busyScenario !== null}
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
        <section className="panel stack-md" aria-labelledby="queue-heading">
          <div className="panel-head">
            <div>
              <h2 id="queue-heading">Incident queue</h2>
              <p className="meta-line">
                Real PostgreSQL incidents for this isolated session, newest first.
              </p>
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
              message="Fetching session incidents from PostgreSQL."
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
                statusFilter || severityFilter
                  ? 'No incidents match these filters'
                  : 'No incidents in this session yet'
              }
              message={
                statusFilter || severityFilter
                  ? 'Clear the status or severity filter to inspect all incidents.'
                  : 'Generate one of the four deterministic scenarios or submit a custom emergency report.'
              }
              action={
                statusFilter || severityFilter ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('')
                      setSeverityFilter('')
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  <button type="button" className="primary" onClick={() => setReportOpen(true)}>
                    Report emergency
                  </button>
                )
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
                        ID {shortId(item.id)} · Score {item.score} / 11 · Affected{' '}
                        {item.affected_count} · Reported sim {formatSimTime(item.reported_sim_s)}
                      </p>
                      {item.description && (
                        <p className="queue-desc text-pretty">{item.description}</p>
                      )}
                    </div>
                    <div className="queue-item-action">
                      <Link className="btn-link primary" to={`/incidents/${item.id}`}>
                        Open incident
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <div className="stack-lg min-w-0">
          <section className="panel stack-md" aria-labelledby="dept-pools-heading">
            <div>
              <h2 id="dept-pools-heading">Departments and pools</h2>
              <p className="meta-line">
                Live session pool availability and modeled endpoint reachability from HTTP.
              </p>
            </div>
            {departmentsQuery.isPending ? (
              <StateNotice
                kind="loading"
                title="Loading department status"
                message="Reading resource capacities and modeled reachability."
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
              <DepartmentStatusList departments={departmentsQuery.data} />
            )}
          </section>

          <section className="panel stack-md" aria-labelledby="events-heading">
            <div>
              <h2 id="events-heading">Recent session activity</h2>
              <p className="meta-line">Ordered backend event log for this demo session.</p>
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
                message="Incident actions, clock steps, and link changes appear here in sequence order."
              />
            ) : (
              <ul className="event-feed tabular-nums">
                {recentEvents.map((ev) => (
                  <li key={ev.id} className="event-feed-item">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>
                        #{ev.event_seq} {labelFor(EVENT_TYPE_LABELS, ev.event_type)}
                      </strong>
                      <span className="meta-line">Sim {formatSimTime(ev.simulated_s)}</span>
                    </div>
                    <p className="meta-line">{formatUtc(ev.created_at)}</p>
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
      </div>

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
      <section className="intro wrap">
        <h1 className="text-balance">Command center</h1>
        <p className="text-pretty">
          Report or generate training emergencies, inspect network-backed notification delivery,
          acknowledge dispatches, and manage departmental resources.
        </p>
        <SessionBar />
      </section>
      <div className="paper">
        <SessionGate
          heading="Start an isolated emergency simulation session"
          description="Each browser owns an isolated PostgreSQL session cookie, four emergency resource pools, and session-scoped link failure overlays."
        >
          <CommandWorkspace />
        </SessionGate>
      </div>
    </>
  )
}
