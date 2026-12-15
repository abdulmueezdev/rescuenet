export const DEPARTMENT_NAMES: Record<string, string> = {
  hospital: 'Hospital',
  police: 'Police',
  fire: 'Fire',
  rescue: 'Rescue',
}

export const RESOURCE_LABELS: Record<string, string> = {
  ambulance: 'Ambulance',
  patrol: 'Patrol',
  fire_engine: 'Fire engine',
  rescue_team: 'Rescue team',
}

export const SCENARIO_LABELS: Record<string, string> = {
  medical_small: 'Medical small',
  fire_multi: 'Fire multi',
  security: 'Security',
  disaster_critical: 'Disaster critical',
}

export const STATUS_LABELS: Record<string, string> = {
  reported: 'Reported',
  classified: 'Classified',
  dispatching: 'Dispatching',
  responding: 'Responding',
  resolved: 'Resolved',
  cancelled: 'Cancelled',
  pending: 'Pending',
  delivered: 'Delivered',
  blocked: 'Blocked',
  unreachable: 'Unreachable',
  acknowledged: 'Acknowledged',
  modeled_reachable: 'Reachable',
  modeled_unreachable: 'Unreachable',
  unknown: 'Unknown',
  permitted: 'Permitted',
  blocked_by_acl: 'Blocked by ACL',
  unsupported: 'Unsupported',
}

export const SEVERITY_LABELS: Record<string, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
}

export const INCIDENT_TYPE_LABELS: Record<string, string> = {
  medical: 'Medical',
  fire: 'Fire',
  security: 'Security',
  disaster: 'Disaster',
}

export const SCORE_REASON_LABELS: Record<string, string> = {
  medical: 'Medical emergency (+1)',
  security: 'Security incident (+1)',
  fire: 'Fire emergency (+2)',
  disaster: 'Disaster emergency (+2)',
  affected_1_4: '1 to 4 people affected (+1)',
  affected_5_19: '5 to 19 people affected (+2)',
  affected_20_100: '20 to 100 people affected (+3)',
  immediate_danger: 'Immediate danger present (+3)',
  hazard_active: 'Active hazard present (+2)',
  infrastructure_blocked: 'Infrastructure blocked (+1)',
}

export const SHORTAGE_REASON_LABELS: Record<string, string> = {
  insufficient_capacity: 'Insufficient capacity: no idle pool units are available.',
  notification_pending: 'Notification has not been dispatched yet.',
  notification_not_acknowledged: 'Delivery succeeded, waiting for operator acknowledgment.',
  notification_blocked: 'Delivery was blocked by modeled ACL policy.',
  notification_unreachable: 'Department endpoint was unreachable on last delivery attempt.',
  current_network_unreachable:
    'Current modeled route to the department endpoint is unreachable. Restore the link, then allocate again.',
  notification_not_eligible: 'Notification is not eligible for resource allocation.',
}

export const EVENT_TYPE_LABELS: Record<string, string> = {
  reported: 'Incident reported',
  classified: 'Incident classified',
  incident_dispatching: 'Dispatch started',
  notification_delivery_attempted: 'Notification delivery attempted',
  notification_acknowledged: 'Notification acknowledged',
  dispatch_evaluated: 'Dispatch allocation evaluated',
  allocation_created: 'Resource units allocated',
  incident_responding: 'Incident responding',
  allocation_released: 'Resource units released',
  incident_resolved: 'Incident resolved',
  incident_cancelled: 'Incident cancelled',
  simulation_advanced: 'Simulated clock advanced',
  topology_link_disabled: 'Topology link disabled',
  topology_link_restored: 'Topology link restored',
}

export function shortId(uuid: string): string {
  return uuid.slice(0, 8)
}

export function formatSimTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return 'Unavailable'
  return `${seconds}s`
}

export function formatUtc(iso: string | null | undefined): string {
  if (!iso) return 'Unavailable'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unavailable'
  return `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`
}

export function formatRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return 'Unavailable'
  return `${Math.round(rate * 1000) / 10}%`
}

export function labelFor(map: Record<string, string>, key: string): string {
  return map[key] ?? key.replaceAll('_', ' ')
}

export function utcDateRange(
  fromDate: string,
  toDate: string,
): { from?: string; to?: string; error?: string } {
  const isoDate = /^\d{4}-\d{2}-\d{2}$/
  if (fromDate && !isoDate.test(fromDate)) return { error: 'Enter a valid From date.' }
  if (toDate && !isoDate.test(toDate)) return { error: 'Enter a valid To date.' }
  if (fromDate && toDate && fromDate > toDate) {
    return { error: 'From date must be on or before To date.' }
  }
  const from = fromDate ? `${fromDate}T00:00:00Z` : undefined
  let to: string | undefined
  if (toDate) {
    const [year, month, day] = toDate.split('-').map(Number)
    const nextDay = new Date(Date.UTC(year, month - 1, day + 1))
    to = nextDay.toISOString().replace('.000Z', 'Z')
  }
  return { from, to }
}
