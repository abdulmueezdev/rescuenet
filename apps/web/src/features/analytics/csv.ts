import type { AnalyticsData } from '../../lib/api'
import { shortId } from '../../lib/format'

export function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  const text = raw === null || raw === undefined ? '' : String(raw)
  // Neutralize spreadsheet formula prefixes (including leading whitespace/control chars)
  // while keeping plain numeric values intact.
  const isPlainNumber = /^-?\d+(\.\d+)?$/.test(text)
  const dangerousPrefix = /^\s*[=+\-@]|^[\t\r\n]/.test(text)
  const safe = dangerousPrefix && !isPlainNumber ? `'${text}` : text
  if (/[",\r\n\t]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`
  }
  return safe
}

export function buildAnalyticsCsv(data: AnalyticsData): string {
  const hasAttempts =
    data.delivery_attempts.denominator > 0 && data.delivery_attempts.success_rate !== null
  const replied = data.notifications.replied_count ?? data.notifications.by_status.acknowledged
  const awaitingReply =
    data.notifications.awaiting_reply_count ?? data.notifications.by_status.delivered
  const deliveredTotal = data.notifications.delivered_total ?? replied + awaitingReply

  const rows: Array<[string, string, string | number, string]> = [
    ['provenance', 'source', 'educational_simulation', 'No real emergency dispatch'],
    ['provenance', 'runtime_verified', String(data.runtime_verified), 'Native Packet Tracer check'],
    ['provenance', 'topology_revision', data.topology_revision, 'Current session topology overlay'],
    ['provenance', 'sim_time_s', data.sim_time_s, 'Authoritative manual simulation seconds'],
    ['provenance', 'as_of_utc', data.as_of, 'Snapshot generation timestamp'],
    ['filters', 'from_utc', data.filters.from ?? 'all', 'Inclusive lower bound'],
    ['filters', 'to_utc', data.filters.to ?? 'all', 'Exclusive upper bound'],
    ['filters', 'incident_type', data.filters.type ?? 'all', 'Filtered cohort'],
    ['filters', 'incident_status', data.filters.status ?? 'all', 'Filtered cohort'],
    ['cohort', 'incidents_total', data.incidents.total, 'Filtered incident cohort'],
    ['cohort', 'incidents_resolved', data.incidents.resolved_count, 'Filtered incident cohort'],
    ['cohort', 'incidents_cancelled', data.incidents.cancelled_count, 'Filtered incident cohort'],
    [
      'cohort',
      'delivery_success_rate',
      hasAttempts ? `${((data.delivery_attempts.success_rate ?? 0) * 100).toFixed(1)}%` : '—',
      hasAttempts
        ? `${data.delivery_attempts.succeeded} delivered / ${data.delivery_attempts.denominator} attempts (${data.delivery_attempts.failed} failed)`
        : 'No attempts yet',
    ],
    ['cohort', 'delivery_succeeded', data.delivery_attempts.succeeded, 'Modeled deliveries'],
    ['cohort', 'delivery_unreachable', data.delivery_attempts.unreachable, 'Modeled failures'],
    ['cohort', 'delivery_blocked', data.delivery_attempts.blocked, 'ACL denials'],
    [
      'cohort',
      'average_response_sim_s',
      data.response_time.average_sim_s ?? 'Unavailable',
      `Included ${data.response_time.included_count}; excluded ${data.response_time.excluded_unresponded_count}`,
    ],
    ['cohort', 'notifications_total', data.notifications.total, 'Filtered incident cohort'],
    [
      'cohort',
      'notifications_delivered_total',
      deliveredTotal,
      'Delivered + acknowledged (replies received)',
    ],
    [
      'cohort',
      'notifications_replies_received',
      replied,
      'Status currently acknowledged',
    ],
    [
      'cohort',
      'notifications_awaiting_reply',
      awaitingReply,
      'Status currently delivered',
    ],
    [
      'cohort',
      'notifications_pending',
      data.notifications.by_status.pending,
      'Not dispatched yet',
    ],
    [
      'cohort',
      'notifications_unreachable',
      data.notifications.by_status.unreachable,
      'Unreachable on latest attempt',
    ],
    [
      'cohort',
      'notifications_blocked',
      data.notifications.by_status.blocked,
      'Blocked by ACL policy',
    ],
    ['severity', 'critical', data.incidents.by_severity.critical, 'Incidents'],
    ['severity', 'high', data.incidents.by_severity.high, 'Incidents'],
    ['severity', 'medium', data.incidents.by_severity.medium, 'Incidents'],
    ['severity', 'low', data.incidents.by_severity.low, 'Incidents'],
    ['type', 'disaster', data.incidents.by_type.disaster, 'Incidents'],
    ['type', 'fire', data.incidents.by_type.fire, 'Incidents'],
    ['type', 'security', data.incidents.by_type.security, 'Incidents'],
    ['type', 'medical', data.incidents.by_type.medical, 'Incidents'],
    ['status', 'reported', data.incidents.by_status.reported, 'Incidents'],
    ['status', 'classified', data.incidents.by_status.classified, 'Incidents'],
    ['status', 'dispatching', data.incidents.by_status.dispatching, 'Incidents'],
    ['status', 'responding', data.incidents.by_status.responding, 'Incidents'],
    ['status', 'resolved', data.incidents.by_status.resolved, 'Incidents'],
    ['status', 'cancelled', data.incidents.by_status.cancelled, 'Incidents'],
  ]

  for (const dept of data.departments) {
    rows.push([
      'department_current_state',
      dept.display_name,
      `${dept.available}/${dept.capacity} ${dept.resource_kind}`,
      `${dept.reachability}; cost=${dept.route_cost ?? 'unavailable'}; backup=${dept.uses_backup}`,
    ])
  }

  const lines = [
    ['section', 'metric', 'value', 'notes'].join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    '',
    [
      'communication_detail',
      'event_seq',
      'incident_id',
      'incident_short_id',
      'incident_type',
      'incident_location',
      'incident_description',
      'direction',
      'department',
      'attempt_number',
      'outcome',
      'origin',
      'destination',
      'path_class',
      'route_cost',
      'topology_revision',
      'simulated_s',
      'recorded_at',
    ].join(','),
    ...(data.communications ?? []).map((comm) =>
      [
        'communication',
        comm.event_seq,
        comm.incident_id,
        shortId(comm.incident_id),
        comm.incident_type,
        comm.incident_location,
        comm.incident_description ?? '',
        comm.direction,
        comm.department_id,
        comm.attempt_number ?? '',
        comm.outcome,
        comm.origin ?? '',
        comm.destination ?? '',
        comm.path_class ?? '',
        comm.route_cost ?? '',
        comm.topology_revision ?? '',
        comm.simulated_s,
        comm.recorded_at,
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ]
  return `${lines.join('\r\n')}\r\n`
}
