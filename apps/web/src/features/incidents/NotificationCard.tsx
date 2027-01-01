import { useSession } from '../session/SessionContext'
import { DepartmentIcon } from '../../components/DepartmentIcon'
import { StatusBadge, toneForStatus } from '../../components/StatusBadge'
import type { Department, IncidentStatus, Notification } from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  RESOURCE_LABELS,
  STATUS_LABELS,
  formatSimTime,
  formatUtc,
  labelFor,
} from '../../lib/format'

export function NotificationCard({
  notification,
  incidentStatus,
  currentDepartment,
  busy,
  onAcknowledge,
  onRetry,
}: {
  notification: Notification
  incidentStatus: IncidentStatus
  currentDepartment?: Department
  busy: boolean
  onAcknowledge: (notification: Notification) => void
  onRetry: (notification: Notification) => void
}) {
  const { session } = useSession()
  const deptName = labelFor(DEPARTMENT_NAMES, notification.department_id)
  const statusStyle = toneForStatus(notification.status)
  const terminal = incidentStatus === 'resolved' || incidentStatus === 'cancelled'
  const canAck = !terminal && notification.status === 'delivered'
  const canRetry =
    incidentStatus === 'dispatching' &&
    (notification.status === 'blocked' || notification.status === 'unreachable') &&
    notification.attempt_count < 5

  const requiredEntries = Object.entries(notification.required_resources)
  const trace = notification.path_trace
  const ackTrace = notification.ack_trace

  let ackHint = ''
  if (terminal) ackHint = 'Incident is closed.'
  else if (notification.status === 'acknowledged') ackHint = 'Acknowledgment recorded.'
  else if (notification.status === 'pending')
    ackHint = 'Send notifications to enable acknowledgment.'
  else if (notification.status !== 'delivered')
    ackHint = 'Delivery must succeed before acknowledgment.'

  let retryHint = ''
  if (
    notification.attempt_count >= 5 &&
    !canRetry &&
    notification.status !== 'delivered' &&
    notification.status !== 'acknowledged'
  ) {
    retryHint = 'Maximum 5 attempts reached. Cancel the incident or reset the session.'
  }

  return (
    <article className="notif-card tabular-nums" aria-label={`${deptName} notification`}>
      <div className="notif-head">
        <div className="flex items-center gap-3 min-w-0">
          <DepartmentIcon name={deptName} size={34} />
          <div className="min-w-0">
            <h3>{deptName}</h3>
            <p className="meta-line">
              Required:{' '}
              {requiredEntries
                .map(([kind, units]) => `${units} ${labelFor(RESOURCE_LABELS, kind)}`)
                .join(', ')}{' '}
              · Attempts: {notification.attempt_count} / 5
            </p>
          </div>
        </div>
        <StatusBadge
          label={labelFor(STATUS_LABELS, notification.status)}
          tone={statusStyle.tone}
          glyph={statusStyle.glyph}
        />
      </div>

      {!terminal && notification.status !== 'acknowledged' && (
        <>
          <div className="notif-actions">
            <button
              type="button"
              className={canAck ? 'btn-sm primary' : 'btn-sm'}
              disabled={busy || !canAck}
              onClick={() => onAcknowledge(notification)}
            >
              Acknowledge {deptName}
            </button>
            {canRetry && (
              <button
                type="button"
                className="btn-sm"
                disabled={busy || !canRetry}
                onClick={() => onRetry(notification)}
              >
                Retry {deptName} delivery
              </button>
            )}
          </div>
          {(ackHint || retryHint) && (
            <p className="meta-line">{[ackHint, retryHint].filter(Boolean).join(' ')}</p>
          )}
        </>
      )}
      {trace && (
        <div className="trace-box stack-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>
              Historical delivery trace (Attempt {trace.attempt_number}, topology rev{' '}
              {trace.topology_revision})
            </strong>
            <div className="flex flex-wrap gap-2">
              {trace.uses_backup && <StatusBadge label="Backup path" tone="warn" glyph="route" />}
              <StatusBadge
                label={labelFor(STATUS_LABELS, trace.model_outcome)}
                tone={toneForStatus(trace.model_outcome).tone}
                glyph={toneForStatus(trace.model_outcome).glyph}
              />
            </div>
          </div>
          <p className="route-direction">
            Forward · {trace.origin} {trace.outcome === 'delivered' ? '→' : '×'} {trace.destination}{' '}
            · {trace.route_cost === null ? 'No route' : `Cost ${trace.route_cost}`}
            {trace.outcome !== 'delivered' && <span> · {trace.reason.replaceAll('_', ' ')}</span>}
          </p>
          <details>
            <summary>Delivery evidence</summary>
            <p className="meta-line">{trace.reason}</p>
            <p className="meta-line">
              {trace.origin} to {trace.destination} via {trace.proxy_protocol.toUpperCase()}{' '}
              reachability proxy · Path class: {trace.path_class} · Route cost:{' '}
              {trace.route_cost !== null ? trace.route_cost : 'Unreachable'} (observed{' '}
              {trace.cost_breakdown.observed_config_cost}, illustrative{' '}
              {trace.cost_breakdown.illustrative_model_cost})
            </p>
            <p className="meta-line">
              Session {session?.id.slice(0, 8)} · Snapshot{' '}
              {trace.model_provenance.snapshot_sha256.slice(0, 10)}
            </p>
            <p className="text-pretty">
              {trace.reason === 'modeled_route_permitted'
                ? 'The model found a route and the access rules allowed delivery.'
                : trace.reason.replaceAll('_', ' ')}
            </p>
            {trace.logical_path.length > 0 && (
              <p className="trace-path">
                <strong>Logical path:</strong> {trace.logical_path.join(' -> ')}
              </p>
            )}
            {trace.physical_links.length > 0 && (
              <div className="link-chip-row">
                <strong>Physical links:</strong>
                {trace.physical_links.map((lid) => {
                  const isBackupLink = lid === 'link-33' || lid === 'link-34'
                  return (
                    <span key={lid} className={isBackupLink ? 'link-chip backup' : 'link-chip'}>
                      {lid}
                    </span>
                  )
                })}
              </div>
            )}
            <p className="meta-line">
              Recorded sim {formatSimTime(trace.simulated_s)} · {formatUtc(trace.recorded_at)} ·{' '}
              {trace.proxy_note}
            </p>
          </details>
        </div>
      )}

      {ackTrace && (
        <div className="trace-box stack-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>
              Historical acknowledgment return path (topology rev {ackTrace.topology_revision})
            </strong>
            {ackTrace.uses_backup && (
              <StatusBadge label="Return backup path" tone="warn" glyph="route" />
            )}
          </div>
          <p className="route-direction">
            Reply · {ackTrace.origin} → {ackTrace.destination} · Cost {ackTrace.route_cost}
          </p>
          <details>
            <summary>Return evidence</summary>
            <p className="meta-line">
              Session {session?.id.slice(0, 8)} · {ackTrace.proxy_protocol.toUpperCase()} · Delivery
              snapshot {trace?.model_provenance.snapshot_sha256.slice(0, 10) ?? 'unavailable'} ·{' '}
              {ackTrace.origin} to {ackTrace.destination} · Cost {ackTrace.route_cost} ·{' '}
              {ackTrace.logical_path.join(' -> ')}
            </p>
            <div className="link-chip-row">
              <strong>Return links:</strong>
              {ackTrace.physical_links.map((lid) => {
                const isBackupLink = lid === 'link-33' || lid === 'link-34'
                return (
                  <span key={lid} className={isBackupLink ? 'link-chip backup' : 'link-chip'}>
                    {lid}
                  </span>
                )
              })}
            </div>
            <p className="meta-line">
              Acknowledged sim {formatSimTime(ackTrace.simulated_s)} ·{' '}
              {formatUtc(ackTrace.recorded_at)}
            </p>
          </details>
        </div>
      )}

      {currentDepartment &&
        trace &&
        (notification.status === 'delivered' || notification.status === 'acknowledged') &&
        currentDepartment.reachability === 'modeled_unreachable' && (
          <p className="field-error">
            Current session topology shows {deptName} is unreachable right now, while historical{' '}
            {notification.status} evidence remains preserved.
          </p>
        )}
    </article>
  )
}
