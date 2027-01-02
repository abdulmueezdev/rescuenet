import type { StatusGlyph, StatusTone } from '../../components/StatusBadge'
import type { Department, Incident, IncidentDetail, Notification } from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  INCIDENT_TYPE_LABELS,
  RESOURCE_LABELS,
  STATUS_LABELS,
  labelFor,
} from '../../lib/format'
import { deliveryRecovery } from './deliveryRecovery'

export type IncidentPrimaryKind =
  | 'dispatch'
  | 'retry'
  | 'ack'
  | 'allocate'
  | 'respond'
  | 'resolve'
  | 'cancel'
  | 'network'
  | 'command'
  | 'analytics'

export interface IncidentNextStep {
  phaseLabel: string
  phaseTone: StatusTone
  phaseGlyph: StatusGlyph
  summary: string
  primaryKind: IncidentPrimaryKind
  primaryLabel: string
  targetNotification?: Notification
  shortDepts: Notification[]
  offlineDepts: Notification[]
  canDispatch: boolean
  canRespond: boolean
  canResolve: boolean
  canAllocateConfirmed: boolean
  terminal: boolean
  releasedSummary: string[]
  activeUnits: number
  totalOutstanding: number
  allAcknowledged: boolean
  initial: boolean
}

export interface CommandNextStep {
  phaseLabel: string
  phaseTone: StatusTone
  phaseGlyph: StatusGlyph
  summary: string
  primaryKind: 'report' | 'incident' | 'analytics'
  primaryLabel: string
  primaryTo?: string
}

export function activeUnitsCount(incident: Pick<IncidentDetail, 'allocations'>): number {
  return incident.allocations
    .filter((alloc) => alloc.status === 'active')
    .reduce((sum, alloc) => sum + alloc.units, 0)
}

export function cancelConfirmationMessage(activeUnits: number): string {
  if (activeUnits > 0) {
    return `Cancelling stops this incident early and releases all ${activeUnits} reserved unit(s) once; use Resolve instead only after units finish responding.`
  }
  return 'Cancelling stops this incident early without marking it resolved; no units are reserved, and the event history stays recorded.'
}

export function deriveIncidentNextStep(
  incident: IncidentDetail,
  departments: Department[],
): IncidentNextStep {
  const deptMap = new Map(departments.map((d) => [d.id, d]))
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

  const outstanding = (n: Notification) => {
    const required = Object.values(n.required_resources)[0] ?? 0
    return Math.max(0, required - (activeAllocatedByDept.get(n.department_id) ?? 0))
  }

  const totalOutstanding = terminal
    ? 0
    : incident.notifications.reduce((sum, n) => sum + outstanding(n), 0)
  const initial = incident.status === 'classified' || hasPending
  const waiting = incident.notifications.filter((n) => n.status === 'delivered')
  const name = (n: Notification) => labelFor(DEPARTMENT_NAMES, n.department_id)
  const reachable = (n: Notification) =>
    deptMap.get(n.department_id)?.reachability !== 'modeled_unreachable'

  const delivered = waiting.find(reachable)
  const failed = incident.notifications.find(
    (n) => n.status === 'blocked' || n.status === 'unreachable',
  )
  const needed = incident.notifications.filter(
    (n) => n.status === 'acknowledged' && outstanding(n) > 0,
  )
  const offlineDepts = incident.notifications.filter(
    (n) => (n.status !== 'acknowledged' || outstanding(n) > 0) && !reachable(n),
  )
  const shortDepts = needed.filter((n) => {
    const dept = deptMap.get(n.department_id)
    return Boolean(dept && reachable(n) && dept.available < outstanding(n))
  })
  const releasedSummary = incident.allocations
    .filter((a) => a.status === 'released')
    .map(
      (a) =>
        `${labelFor(DEPARTMENT_NAMES, a.department_id)} · ${a.units} ${labelFor(RESOURCE_LABELS, a.resource_kind)}`,
    )
  const canDispatch =
    !terminal && incident.status !== 'responding' && (initial || needed.length > 0)
  const canRespond =
    incident.status === 'dispatching' && allAcknowledged && totalOutstanding === 0
  const canResolve = incident.status === 'responding'
  const canAllocateConfirmed = !terminal && !initial && !allAcknowledged && needed.length > 0
  const activeUnits = activeUnitsCount(incident)
  const recovery = deliveryRecovery(incident.notifications, departments)

  const base = {
    shortDepts,
    offlineDepts,
    canDispatch,
    canRespond,
    canResolve,
    canAllocateConfirmed,
    terminal,
    releasedSummary,
    activeUnits,
    totalOutstanding,
    allAcknowledged,
    initial,
  }

  if (terminal) {
    const isCancelled = incident.status === 'cancelled'
    return {
      ...base,
      phaseLabel: isCancelled ? 'CANCELLED' : 'RESOLVED',
      phaseTone: isCancelled ? 'neutral' : 'ok',
      phaseGlyph: isCancelled ? 'cross' : 'check',
      summary: releasedSummary.length
        ? `Released · ${releasedSummary.join(', ')}.`
        : isCancelled
          ? 'Incident cancelled. No units were reserved.'
          : 'Incident resolved. No units were reserved.',
      primaryKind: 'analytics',
      primaryLabel: 'Next: Review session analytics →',
    }
  }

  if (initial) {
    const pendingCount = incident.notifications.length
    return {
      ...base,
      phaseLabel: 'CLASSIFIED',
      phaseTone: 'info',
      phaseGlyph: 'route',
      summary: `This report was classified automatically and is ready to notify ${pendingCount} department${pendingCount === 1 ? '' : 's'}.`,
      primaryKind: 'dispatch',
      primaryLabel: 'Next: Send emergency notifications →',
    }
  }

  if (canResolve) {
    return {
      ...base,
      phaseLabel: 'RESPONDING',
      phaseTone: 'violet',
      phaseGlyph: 'route',
      summary: 'Units are responding. Resolve when the exercise finishes to release them.',
      primaryKind: 'resolve',
      primaryLabel: 'Next: Resolve emergency →',
    }
  }

  if (canRespond) {
    return {
      ...base,
      phaseLabel: 'READY TO RESPOND',
      phaseTone: 'violet',
      phaseGlyph: 'check',
      summary: 'Every department confirmed receipt and all units are reserved for response.',
      primaryKind: 'respond',
      primaryLabel: 'Next: Mark units responding →',
    }
  }

  if (failed) {
    if (failed.attempt_count >= 5) {
      return {
        ...base,
        phaseLabel: 'ACTION NEEDED · LIMIT REACHED',
        phaseTone: 'danger',
        phaseGlyph: 'cross',
        summary:
          recovery ??
          `All five attempts to reach ${name(failed)} failed. Cancel this incident.`,
        primaryKind: 'cancel',
        primaryLabel: 'Next: Cancel incident →',
        targetNotification: failed,
      }
    }
    const isReachableNow = deptMap.get(failed.department_id)?.reachability === 'modeled_reachable'
    if (isReachableNow) {
      return {
        ...base,
        phaseLabel: 'ACTION NEEDED · RETRY',
        phaseTone: 'warn',
        phaseGlyph: 'route',
        summary: recovery ?? `Retry delivery to ${name(failed)}. The route is available now.`,
        primaryKind: 'retry',
        primaryLabel: `Next: Retry delivery to ${name(failed)} →`,
        targetNotification: failed,
      }
    }
    return {
      ...base,
      phaseLabel: 'ACTION NEEDED · ROUTE DOWN',
      phaseTone: 'danger',
      phaseGlyph: 'cross',
      summary:
        recovery ?? `Restore the route to ${name(failed)} in Network, then retry delivery.`,
      primaryKind: 'network',
      primaryLabel: 'Next: Restore link in Network →',
      targetNotification: failed,
    }
  }

  const offlineDelivered = waiting.find((n) => !reachable(n))
  if (offlineDelivered) {
    return {
      ...base,
      phaseLabel: 'ACTION NEEDED · RETURN DOWN',
      phaseTone: 'danger',
      phaseGlyph: 'cross',
      summary:
        recovery ??
        `Restore the return route from ${name(offlineDelivered)} in Network before confirming receipt.`,
      primaryKind: 'network',
      primaryLabel: 'Next: Restore return route →',
      targetNotification: offlineDelivered,
    }
  }

  if (delivered) {
    return {
      ...base,
      phaseLabel: 'DISPATCHING · AWAITING REPLY',
      phaseTone: 'info',
      phaseGlyph: 'clock',
      summary: `Waiting for ${waiting.map(name).join(', ')} to confirm receipt before allocating units.`,
      primaryKind: 'ack',
      primaryLabel: `Next: Confirm receipt from ${name(delivered)} →`,
      targetNotification: delivered,
    }
  }

  if (offlineDepts.length > 0) {
    return {
      ...base,
      phaseLabel: 'ACTION NEEDED · ROUTE DOWN',
      phaseTone: 'danger',
      phaseGlyph: 'cross',
      summary: `Restore the route to ${offlineDepts.map(name).join(', ')} in Network before allocating units.`,
      primaryKind: 'network',
      primaryLabel: 'Next: Restore link in Network →',
      targetNotification: offlineDepts[0],
    }
  }

  if (shortDepts.length > 0) {
    return {
      ...base,
      phaseLabel: 'ACTION NEEDED · SHORTAGE',
      phaseTone: 'warn',
      phaseGlyph: 'warn',
      summary: `All departments confirmed receipt, but ${shortDepts.map(name).join(', ')} needs idle units before allocation.`,
      primaryKind: 'command',
      primaryLabel: 'Next: Check other incidents →',
    }
  }

  return {
    ...base,
    phaseLabel: 'DISPATCHING · ALLOCATE',
    phaseTone: 'info',
    phaseGlyph: 'route',
    summary: `All departments confirmed receipt. Reserve ${totalOutstanding} required unit(s) next.`,
    primaryKind: 'allocate',
    primaryLabel: 'Next: Allocate required resources →',
  }
}

export function deriveCommandNextStep(
  incidents: Incident[],
  disabledLinks: string[],
  totalCount: number | null,
): CommandNextStep {
  if (incidents.length === 0) {
    return {
      phaseLabel: 'READY',
      phaseTone: 'info',
      phaseGlyph: 'dot',
      summary:
        disabledLinks.length > 0
          ? `${disabledLinks.length} modeled link(s) are disabled. Start a report or pick a scenario to test delivery.`
          : 'No emergencies are open yet. Start a practice report or pick a scenario below.',
      primaryKind: 'report',
      primaryLabel: 'Next: Report emergency →',
    }
  }

  const active = incidents.find((item) => item.status !== 'resolved' && item.status !== 'cancelled')
  if (active) {
    const typeLabel = labelFor(INCIDENT_TYPE_LABELS, active.type)
    const siteLabel = labelFor(DEPARTMENT_NAMES, active.site)
    const statusLabel = labelFor(STATUS_LABELS, active.status)
    const phaseTone: StatusTone =
      disabledLinks.length > 0
        ? 'warn'
        : active.status === 'responding'
          ? 'violet'
          : 'info'
    return {
      phaseLabel: disabledLinks.length > 0 ? 'LINK DISRUPTED' : statusLabel.toUpperCase(),
      phaseTone,
      phaseGlyph: disabledLinks.length > 0 ? 'warn' : 'route',
      summary:
        disabledLinks.length > 0
          ? `${typeLabel} at ${siteLabel} is ${statusLabel.toLowerCase()} with ${disabledLinks.length} disabled link(s) affecting delivery.`
          : `${typeLabel} at ${siteLabel} is ${statusLabel.toLowerCase()} and needs your next action.`,
      primaryKind: 'incident',
      primaryLabel: `Next: Open ${typeLabel.toLowerCase()} incident →`,
      primaryTo: `/incidents/${active.id}`,
    }
  }

  const count = totalCount ?? incidents.length
  return {
    phaseLabel: 'COMPLETE',
    phaseTone: 'ok',
    phaseGlyph: 'check',
    summary: `${count === 1 ? 'The incident is' : `All ${count} incidents are`} closed and reserved units are back in their pools.`,
    primaryKind: 'analytics',
    primaryLabel: 'Next: Review analytics →',
    primaryTo: '/analytics',
  }
}
