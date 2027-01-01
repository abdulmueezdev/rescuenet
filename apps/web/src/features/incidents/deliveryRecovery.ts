import type { Department, Notification } from '../../lib/api'
import { DEPARTMENT_NAMES, labelFor } from '../../lib/format'

export function deliveryRecovery(
  notifications: Pick<Notification, 'department_id' | 'status' | 'attempt_count'>[],
  departments: Pick<Department, 'id' | 'reachability'>[],
) {
  const reachability = (n: Pick<Notification, 'department_id'>) =>
    departments.find((d) => d.id === n.department_id)?.reachability
  const failed = notifications.find((n) => n.status === 'blocked' || n.status === 'unreachable')
  if (failed) {
    const name = labelFor(DEPARTMENT_NAMES, failed.department_id)
    if (failed.attempt_count >= 5) return `All five attempts to reach ${name} failed. Cancel this incident.`
    const state = reachability(failed)
    if (state === 'modeled_reachable') {
      return `Retry delivery to ${name}. The route is available now.`
    }
    if (state === 'modeled_unreachable') {
      return `Restore the route to ${name} in Network, then retry delivery.`
    }
    return `Check the route to ${name} in Network before retrying delivery.`
  }

  const offline = notifications.find(
    (n) => n.status === 'delivered' && reachability(n) === 'modeled_unreachable',
  )
  return offline
    ? `Restore the return route from ${labelFor(DEPARTMENT_NAMES, offline.department_id)} in Network before confirming receipt.`
    : null
}
