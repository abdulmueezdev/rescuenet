import { StatusBadge, toneForStatus } from '../../components/StatusBadge'
import type {
  Allocation,
  Department,
  IncidentStatus,
  Notification,
  ResourceOutcome,
  ShortageReason,
} from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  RESOURCE_LABELS,
  SHORTAGE_REASON_LABELS,
  labelFor,
} from '../../lib/format'

function allocationLabel(reason: ShortageReason, available?: number) {
  if (reason === 'notification_not_acknowledged') return 'Waiting for reply'
  if (reason === 'insufficient_capacity')
    return available === 0 ? 'No units available' : 'Not enough units'
  return reason.replaceAll('_', ' ')
}

function inferShortageReason(
  notification: Notification,
  incidentStatus: IncidentStatus,
  department: Department | undefined,
  outstanding: number,
  dispatchOutcome: ResourceOutcome | undefined,
): ShortageReason | null {
  if (outstanding <= 0) return null
  if (notification.status === 'pending') return 'notification_pending'
  if (notification.status === 'blocked') return 'notification_blocked'
  if (notification.status === 'unreachable') return 'notification_unreachable'
  if (notification.status === 'delivered') return 'notification_not_acknowledged'
  if (notification.status === 'acknowledged' && incidentStatus === 'dispatching') {
    if (department && department.reachability !== 'modeled_reachable') {
      return 'current_network_unreachable'
    }
    if (!department) return dispatchOutcome?.shortage_reason ?? null
    if (department.available < outstanding) {
      return 'insufficient_capacity'
    }
  }
  return null
}

export function ResourceAllocationTable({
  notifications,
  allocations,
  departments,
  incidentStatus,
  dispatchOutcomes,
}: {
  notifications: Notification[]
  allocations: Allocation[]
  departments: Department[]
  incidentStatus: IncidentStatus
  dispatchOutcomes?: ResourceOutcome[]
}) {
  const deptMap = new Map(departments.map((d) => [d.id, d]))
  const outcomeMap = new Map((dispatchOutcomes ?? []).map((o) => [o.department_id, o]))

  return (
    <div className="table-scroll">
      <table className="data-table data-table-responsive tabular-nums">
        <thead>
          <tr>
            <th scope="col">Department</th>
            <th scope="col">Resource</th>
            <th scope="col">Required</th>
            <th scope="col">Active</th>
            <th scope="col">Released</th>
            <th scope="col">Outstanding</th>
            <th scope="col">Pool</th>
            <th scope="col">Allocation status / shortage reason</th>
          </tr>
        </thead>
        <tbody>
          {notifications.map((notif) => {
            const [[resourceKind, required = 0] = ['ambulance', 0]] = Object.entries(
              notif.required_resources,
            )
            const activeUnits = allocations
              .filter((a) => a.department_id === notif.department_id && a.status === 'active')
              .reduce((sum, a) => sum + a.units, 0)
            const releasedUnits = allocations
              .filter((a) => a.department_id === notif.department_id && a.status === 'released')
              .reduce((sum, a) => sum + a.units, 0)

            const terminal = incidentStatus === 'resolved' || incidentStatus === 'cancelled'
            const outstanding = terminal ? 0 : Math.max(0, required - activeUnits)
            const dept = deptMap.get(notif.department_id)
            const outcome = outcomeMap.get(notif.department_id)
            const shortage = inferShortageReason(notif, incidentStatus, dept, outstanding, outcome)

            let detailNote = 'Allocation complete'
            let badgeTone: 'ok' | 'warn' | 'danger' | 'neutral' = 'ok'
            if (terminal) {
              detailNote =
                releasedUnits > 0
                  ? `${releasedUnits} unit(s) released on ${incidentStatus}`
                  : `Closed (${incidentStatus})`
              badgeTone = 'neutral'
            } else if (outstanding === 0) {
              detailNote = 'Full demand allocated'
              badgeTone = 'ok'
            } else if (shortage) {
              detailNote = SHORTAGE_REASON_LABELS[shortage] ?? shortage
              badgeTone =
                shortage === 'insufficient_capacity' ||
                shortage === 'current_network_unreachable' ||
                shortage === 'notification_unreachable' ||
                shortage === 'notification_blocked'
                  ? 'danger'
                  : 'warn'
            } else {
              detailNote = 'Acknowledged. Choose Allocate required resources.'
              badgeTone = 'warn'
            }

            return (
              <tr key={notif.id}>
                <td data-label="Department">{labelFor(DEPARTMENT_NAMES, notif.department_id)}</td>
                <td data-label="Resource">{labelFor(RESOURCE_LABELS, resourceKind)}</td>
                <td data-label="Required">{required}</td>
                <td data-label="Active allocated">
                  <span key={activeUnits} className="unit-count">
                    {activeUnits}
                  </span>
                </td>
                <td data-label="Released">{releasedUnits}</td>
                <td data-label="Outstanding">{outstanding}</td>
                <td data-label="Pool available">
                  {dept ? `${dept.available} / ${dept.capacity}` : 'Unavailable'}
                </td>
                <td data-label="Status / shortage" className="cell-wide">
                  <div className="stack-xs">
                    {shortage ? (
                      <StatusBadge
                        label={allocationLabel(shortage, dept?.available)}
                        tone={badgeTone}
                        glyph={toneForStatus(notif.status).glyph}
                      />
                    ) : (
                      <StatusBadge
                        label={
                          terminal
                            ? incidentStatus
                            : outstanding
                              ? 'Ready to allocate'
                              : 'Allocated'
                        }
                        tone={badgeTone}
                        glyph="check"
                      />
                    )}
                    <span className="meta-line">{detailNote}</span>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
