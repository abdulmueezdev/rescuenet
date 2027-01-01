import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { usePageMeta } from '../../app/usePageMeta'
import { BarChart } from '../../components/BarChart'
import { StateNotice } from '../../components/StateNotice'
import {
  type IncidentStatus,
  type IncidentType,
  describeApiError,
  getAnalytics,
} from '../../lib/api'
import { formatRate, formatSimTime, formatUtc, utcDateRange } from '../../lib/format'
import { buildAnalyticsCsv } from './csv'
import { DepartmentStatusList } from '../departments/DepartmentStatusList'
import { SessionBar } from '../session/SessionBar'
import { sKey, useSession } from '../session/SessionContext'
import { SessionGate } from '../session/SessionGate'

interface AppliedFilters {
  from?: string
  to?: string
  type: IncidentType | ''
  status: IncidentStatus | ''
}

function AnalyticsWorkspace() {
  const { session, handleAuthError } = useSession()
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [typeFilter, setTypeFilter] = useState<IncidentType | ''>('')
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | ''>('')
  const [filterError, setFilterError] = useState<string | null>(null)
  const [applied, setApplied] = useState<AppliedFilters>({ type: '', status: '' })

  const sid = session?.id
  const analyticsQuery = useQuery({
    queryKey: sKey(sid, 'analytics', applied),
    queryFn: ({ signal }) => getAnalytics(applied, signal),
    enabled: Boolean(sid),
  })

  useEffect(() => {
    if (analyticsQuery.isError) handleAuthError(analyticsQuery.error)
  }, [analyticsQuery.isError, analyticsQuery.error, handleAuthError])

  function applyFilters(event: React.FormEvent) {
    event.preventDefault()
    setFilterError(null)
    const range = utcDateRange(fromDate, toDate)
    if (range.error) {
      setFilterError(range.error)
      return
    }
    setApplied({
      from: range.from,
      to: range.to,
      type: typeFilter,
      status: statusFilter,
    })
  }

  function clearFilters() {
    setFromDate('')
    setToDate('')
    setTypeFilter('')
    setStatusFilter('')
    setFilterError(null)
    setApplied({ type: '', status: '' })
  }

  const data = analyticsQuery.data

  function downloadCsv() {
    if (!data) return
    const blob = new Blob([buildAnalyticsCsv(data)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'rescuenet-analytics.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="wrap analytics-workspace stack-lg tabular-nums">
      <section
        className="panel stack-sm analytics-filter-panel"
        aria-labelledby="analytics-filters-heading"
      >
        <div>
          <h2 id="analytics-filters-heading">Cohort filters (UTC)</h2>
          <p className="meta-line">
            Select the incident cohort by UTC date (00:00:00Z inclusive to next day 00:00:00Z
            exclusive), type, or status. Department availability always reflects current session
            state.
          </p>
        </div>

        <form onSubmit={applyFilters} className="analytics-filter-form" noValidate>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="filter-from">From date (UTC)</label>
              <input
                id="filter-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="filter-to">To date (UTC)</label>
              <input
                id="filter-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="filter-type">Incident type</label>
              <select
                id="filter-type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as IncidentType | '')}
              >
                <option value="">All types</option>
                <option value="medical">Medical</option>
                <option value="fire">Fire</option>
                <option value="security">Security</option>
                <option value="disaster">Disaster</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="filter-status">Incident status</label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | '')}
              >
                <option value="">All statuses</option>
                <option value="reported">Reported</option>
                <option value="classified">Classified</option>
                <option value="dispatching">Dispatching</option>
                <option value="responding">Responding</option>
                <option value="resolved">Resolved</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="analytics-filter-actions flex flex-wrap gap-3">
            <button type="submit" className="btn-sm primary">
              Apply filters
            </button>
            <button type="button" className="btn-sm" onClick={clearFilters}>
              Clear filters
            </button>
            <button type="button" className="btn-sm" disabled={!data} onClick={downloadCsv}>
              Download analytics CSV
            </button>
          </div>

          {filterError && (
            <p className="field-error analytics-filter-error" role="alert">
              {filterError}
            </p>
          )}
        </form>
      </section>

      {analyticsQuery.isPending ? (
        <StateNotice
          kind="loading"
          title="Loading analytics"
          message="Computing session aggregates in PostgreSQL."
        />
      ) : analyticsQuery.isError ? (
        <StateNotice
          kind="error"
          title="Could not load analytics"
          message={describeApiError(analyticsQuery.error)}
          action={
            <button type="button" onClick={() => void analyticsQuery.refetch()}>
              Retry
            </button>
          }
        />
      ) : (
        data && (
          <>
            <p className="meta-line">
              Source: educational simulation (runtime verified: {String(data.runtime_verified)}) ·
              Topology rev {data.topology_revision} · Simulated time{' '}
              {formatSimTime(data.sim_time_s)} · As of {formatUtc(data.as_of)}
            </p>

            <section className="summary-strip" aria-label="Filtered cohort metrics">
              <article className="metric-box">
                <h3>Total incidents</h3>
                <p className="metric-big">{data.incidents.total}</p>
                <p className="meta-line">
                  Resolved: {data.incidents.resolved_count} · Cancelled:{' '}
                  {data.incidents.cancelled_count}
                </p>
              </article>

              <article className="metric-box">
                <h3>Delivery success rate</h3>
                <p className="metric-big">{formatRate(data.delivery_attempts.success_rate)}</p>
                <p className="meta-line">
                  {data.delivery_attempts.succeeded} succeeded /{' '}
                  {data.delivery_attempts.denominator} attempts ({data.delivery_attempts.failed}{' '}
                  failed)
                </p>
              </article>

              <article className="metric-box">
                <h3>Avg simulated response</h3>
                <p className="metric-big">
                  {data.response_time.average_sim_s !== null
                    ? `${data.response_time.average_sim_s}s`
                    : 'Unavailable'}
                </p>
                <p className="meta-line">
                  Included: {data.response_time.included_count} · Excluded unresponded:{' '}
                  {data.response_time.excluded_unresponded_count}
                </p>
              </article>

              <article className="metric-box">
                <h3>Notifications</h3>
                <p className="metric-big">{data.notifications.total}</p>
                <p className="meta-line">
                  Ack: {data.notifications.by_status.acknowledged} · Delivered:{' '}
                  {data.notifications.by_status.delivered} · Pending:{' '}
                  {data.notifications.by_status.pending} · Unreachable:{' '}
                  {data.notifications.by_status.unreachable} · Blocked:{' '}
                  {data.notifications.by_status.blocked}
                </p>
              </article>
            </section>

            {data.incidents.total === 0 && (
              <StateNotice
                kind="empty"
                title="No incidents in the selected cohort"
                message="Undefined averages and delivery rates display as Unavailable rather than zero."
              />
            )}

            <div className="charts-grid">
              <BarChart
                title="Incidents by severity"
                unitLabel="Incidents"
                total={data.incidents.total}
                items={[
                  {
                    label: 'Critical',
                    value: data.incidents.by_severity.critical,
                    color: 'var(--color-ember)',
                  },
                  {
                    label: 'High',
                    value: data.incidents.by_severity.high,
                    color: 'var(--color-sunburst)',
                  },
                  {
                    label: 'Medium',
                    value: data.incidents.by_severity.medium,
                    color: 'var(--color-electric-blue)',
                  },
                  {
                    label: 'Low',
                    value: data.incidents.by_severity.low,
                    color: 'var(--color-mint-pop)',
                  },
                ]}
              />

              <BarChart
                title="Incidents by emergency type"
                unitLabel="Incidents"
                total={data.incidents.total}
                items={[
                  {
                    label: 'Disaster',
                    value: data.incidents.by_type.disaster,
                    color: 'var(--color-ember)',
                  },
                  {
                    label: 'Fire',
                    value: data.incidents.by_type.fire,
                    color: 'var(--color-sunburst)',
                  },
                  {
                    label: 'Security',
                    value: data.incidents.by_type.security,
                    color: 'var(--color-electric-blue)',
                  },
                  {
                    label: 'Medical',
                    value: data.incidents.by_type.medical,
                    color: 'var(--color-lavender)',
                  },
                ]}
              />

              <BarChart
                title="Incidents by lifecycle status"
                unitLabel="Incidents"
                total={data.incidents.total}
                items={[
                  {
                    label: 'Reported',
                    value: data.incidents.by_status.reported,
                    color: 'var(--color-soft-mist)',
                  },
                  {
                    label: 'Classified',
                    value: data.incidents.by_status.classified,
                    color: 'var(--color-sky-wash)',
                  },
                  {
                    label: 'Dispatching',
                    value: data.incidents.by_status.dispatching,
                    color: 'var(--color-electric-blue)',
                  },
                  {
                    label: 'Responding',
                    value: data.incidents.by_status.responding,
                    color: 'var(--color-sunburst)',
                  },
                  {
                    label: 'Resolved',
                    value: data.incidents.by_status.resolved,
                    color: 'var(--color-mint-pop)',
                  },
                  {
                    label: 'Cancelled',
                    value: data.incidents.by_status.cancelled,
                    color: 'var(--color-concrete-gray)',
                  },
                ]}
              />

              <BarChart
                title="Modeled delivery attempts by outcome"
                unitLabel="Attempts"
                total={data.delivery_attempts.denominator}
                items={[
                  {
                    label: 'Succeeded (delivered)',
                    value: data.delivery_attempts.succeeded,
                    color: 'var(--color-mint-pop)',
                  },
                  {
                    label: 'Unreachable',
                    value: data.delivery_attempts.unreachable,
                    color: 'var(--color-ember)',
                  },
                  {
                    label: 'Blocked by ACL',
                    value: data.delivery_attempts.blocked,
                    color: 'var(--color-sunburst)',
                  },
                ]}
              />
            </div>

            <section className="panel stack-md" aria-labelledby="analytics-depts-heading">
              <div>
                <h2 id="analytics-depts-heading">
                  Current session department capacity and reachability
                </h2>
                <p className="meta-line">
                  Scope: current session state (not filtered by date range or status).
                </p>
              </div>
              <DepartmentStatusList departments={data.departments} />
            </section>
          </>
        )
      )}
    </div>
  )
}

export function AnalyticsPage() {
  usePageMeta(
    'Analytics',
    'Review SQL-backed RescueNet cohort statistics, delivery attempt denominators, simulated response times, and pool availability.',
  )
  return (
    <>
      <section className="intro wrap analytics-intro">
        <h1 className="text-balance">Analytics</h1>
        <p className="text-pretty">
          Compare successful deliveries with all attempts, including retries. Check reachability to
          see which departments can receive messages now.
        </p>
        <SessionBar />
      </section>
      <div className="paper">
        <SessionGate
          heading="Start a demo session to view analytics"
          description="Analytics aggregate only records inside your active browser session."
        >
          <AnalyticsWorkspace />
        </SessionGate>
      </div>
    </>
  )
}
