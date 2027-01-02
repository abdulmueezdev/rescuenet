import { useQuery } from '@tanstack/react-query'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { StateNotice } from '../../components/StateNotice'
import {
  type AckTrace,
  type DepartmentId,
  type EventItem,
  type Incident,
  type IncidentDetail,
  type IncidentStatus,
  type NotificationTrace,
  type Snapshot,
  describeApiError,
  getIncident,
  getTopologyState,
  listDepartments,
  listEvents,
  listIncidents,
  topology,
} from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  INCIDENT_TYPE_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  formatSimTime,
  formatUtc,
  labelFor,
  shortId,
} from '../../lib/format'
import { deliveryRecovery } from './deliveryRecovery'
import { Diagram } from '../network/Diagram'
import { sKey, useSession } from '../session/SessionContext'
import { Player } from '../labs/Player'
import { recordedWalkthrough, type RecordedCommunication, type RecordedDeliveryTrace, type Walkthrough } from '../labs/model'

type Communication = {
  id: string
  event: EventItem
  department: DepartmentId
  direction: 'delivery' | 'acknowledgment'
  status: string
  trace: RecordedCommunication
  walkthrough: Walkthrough | null
}

const statusLabel: Record<string, string> = {
  delivered: 'Delivered',
  acknowledged: 'Acknowledged',
  blocked: 'Blocked',
  unreachable: 'Unreachable',
}

function pathLabel(path: unknown) {
  switch (path) {
    case 'primary': return 'Primary'
    case 'backup': return 'Backup'
    case 'local': return 'Local'
    case 'none': return 'No path'
    default: return 'Unavailable'
  }
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : []
}

async function allSessionEvents(signal?: AbortSignal): Promise<EventItem[]> {
  const events: EventItem[] = []
  let cursor: string | undefined
  do {
    const page = await listEvents({ cursor, limit: 100 }, signal)
    events.push(...page.items)
    cursor = page.next_cursor ?? undefined
  } while (cursor)
  return events
}

async function allSessionIncidents(signal?: AbortSignal) {
  const incidents: Incident[] = []
  let cursor: string | undefined
  do {
    const page = await listIncidents({ cursor, limit: 50 }, signal)
    incidents.push(...page.items)
    cursor = page.next_cursor ?? undefined
  } while (cursor)
  return incidents
}

function fallbackDelivery(event: EventItem, payload: Record<string, unknown>): RecordedDeliveryTrace | null {
  const department = payload.department_id
  if (typeof department !== 'string' || !['hospital', 'police', 'fire', 'rescue'].includes(department)) return null
  const status = payload.outcome
  if (status !== 'delivered' && status !== 'blocked' && status !== 'unreachable') return null
  const origin = typeof payload.origin === 'string' ? payload.origin : 'HTTP'
  const destination = typeof payload.destination === 'string' ? payload.destination : ''
  const links = stringList(payload.physical_links)
  if (!destination) return null
  return {
    origin,
    destination,
    topology_revision: typeof payload.topology_revision === 'number' ? payload.topology_revision : 0,
    outcome: status,
    reason: typeof payload.reason === 'string' ? payload.reason : 'historical route details incomplete',
    logical_path: stringList(payload.logical_path),
    physical_nodes: stringList(payload.physical_nodes),
    physical_links: links,
    route_cost: typeof payload.route_cost === 'number' ? payload.route_cost : null,
    path_class: payload.path_class === 'primary' || payload.path_class === 'backup' || payload.path_class === 'local'
      ? payload.path_class
      : payload.path_class === 'none' || status === 'unreachable' ? 'none' : undefined,
    uses_backup: payload.uses_backup === true,
    simulated_s: event.simulated_s,
    recorded_at: event.created_at,
  }
}

function communicationsFor(
  incident: IncidentDetail,
  events: EventItem[],
  snapshot: Snapshot,
): Communication[] {
  const notifications = new Map(incident.notifications.map((item) => [item.id, item]))
  return events
    .filter((event) => event.incident_id === incident.id)
    .flatMap((event): Communication[] => {
      const payload = objectValue(event.payload) ?? {}
      if (event.event_type === 'notification_delivery_attempted') {
        const stored = objectValue(payload.path_trace) as unknown as NotificationTrace | null
        const id = typeof payload.notification_id === 'string' ? payload.notification_id : ''
        const attempt = typeof payload.attempt_number === 'number' ? payload.attempt_number : 0
        const latest = notifications.get(id)?.path_trace
        const trace = stored ?? (latest?.attempt_number === attempt ? latest : null) ?? fallbackDelivery(event, payload)
        if (!trace) return []
        const department = trace.department_id ?? notifications.get(id)?.department_id ??
          (typeof payload.department_id === 'string' ? payload.department_id as DepartmentId : null)
        if (!department) return []
        return [{
          id: `${event.id}-delivery`,
          event,
          department,
          direction: 'delivery',
          status: trace.outcome,
          trace: { kind: 'delivery', trace },
          walkthrough: recordedWalkthrough({ kind: 'delivery', trace }, snapshot),
        }]
      }
      if (event.event_type === 'notification_acknowledged') {
        const id = typeof payload.notification_id === 'string' ? payload.notification_id : ''
        const stored = objectValue(payload.ack_trace) as unknown as AckTrace | null
        const trace = stored ?? notifications.get(id)?.ack_trace ?? null
        if (!trace) return []
        const department = notifications.get(id)?.department_id ??
          (typeof payload.department_id === 'string' ? payload.department_id as DepartmentId : null)
        if (!department) return []
        return [{
          id: `${event.id}-ack`,
          event,
          department,
          direction: 'acknowledgment',
          status: 'acknowledged',
          trace: { kind: 'acknowledgment', trace },
          walkthrough: recordedWalkthrough({ kind: 'acknowledgment', trace }, snapshot),
        }]
      }
      return []
    })
    .sort((a, b) => a.event.event_seq - b.event.event_seq)
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character)
}

function communicationRows(events: EventItem[], incidents: IncidentDetail[]): string {
  return events.flatMap((event) => {
    if (!event.event_type.startsWith('notification_')) return []
    const payload = objectValue(event.payload) ?? {}
    const ack = event.event_type === 'notification_acknowledged'
    const notificationId = typeof payload.notification_id === 'string' ? payload.notification_id : ''
    const notification = incidents.find((item) => item.id === event.incident_id)?.notifications.find((item) => item.id === notificationId)
    const attempt = typeof payload.attempt_number === 'number' ? payload.attempt_number : 0
    const traceValue = objectValue(payload.path_trace) ?? objectValue(payload.ack_trace) ??
      (ack ? notification?.ack_trace ?? null : notification?.path_trace?.attempt_number === attempt ? notification.path_trace : null) ??
      payload
    const trace = objectValue(traceValue) ?? {}
    return [`<tr><td>${ack ? 'Acknowledgment' : 'Notification'}</td><td>${escapeHtml(payload.department_id ?? notification?.department_id ?? trace.department_id ?? 'Unavailable')}</td><td>${escapeHtml(trace.origin ?? 'Unavailable')} → ${escapeHtml(trace.destination ?? 'Unavailable')}</td><td>${escapeHtml(stringList(trace.logical_path).join(' → ') || 'Unavailable')}</td><td>${escapeHtml(stringList(trace.physical_links).join(' → ') || 'No recorded links')}</td><td>${pathLabel(trace.path_class)}</td><td>${escapeHtml(trace.route_cost ?? 'Unavailable')}</td><td>${escapeHtml(trace.outcome ?? (ack ? 'Acknowledged' : payload.outcome ?? 'Unavailable'))}</td><td>Rev ${escapeHtml(trace.topology_revision ?? payload.topology_revision ?? 'Unavailable')}</td><td>Sim ${escapeHtml(trace.simulated_s ?? event.simulated_s)} · ${escapeHtml(trace.recorded_at ?? event.created_at)}</td></tr>`]
  }).join('')
}

function reportDocument(incident: IncidentDetail, events: EventItem[], diagramSvg: string): string {
  const communications = communicationRows(events, [incident])
  const allocationRows = incident.allocations.map((allocation) =>
    `<tr><td>${escapeHtml(labelFor(DEPARTMENT_NAMES, allocation.department_id))}</td><td>${escapeHtml(labelFor({ ambulance: 'Ambulance', patrol: 'Patrol', fire_engine: 'Fire engine', rescue_team: 'Rescue team' }, allocation.resource_kind))}</td><td>${allocation.units}</td><td>${escapeHtml(allocation.status)}</td><td>${escapeHtml(allocation.released_at ?? 'Not released')}</td></tr>`,
  ).join('')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>RescueNet report ${escapeHtml(shortId(incident.id))}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:32px auto;padding:0 20px;color:#171717}h1,h2{line-height:1.15}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #777;padding:7px;text-align:left;overflow-wrap:anywhere}th{background:#eee}svg{max-width:100%;height:auto;border:1px solid #555}.notice{border:2px solid;padding:14px}.muted{color:#444}</style><h1>RescueNet incident report</h1><p><strong>${escapeHtml(labelFor(INCIDENT_TYPE_LABELS, incident.type))} · ${escapeHtml(labelFor(DEPARTMENT_NAMES, incident.site))}</strong> · ${escapeHtml(labelFor(SEVERITY_LABELS, incident.severity))} · ${escapeHtml(labelFor(STATUS_LABELS, incident.status))}</p><p>Location: ${escapeHtml(labelFor(DEPARTMENT_NAMES, incident.site))} · Affected: ${incident.affected_count} · Incident: ${escapeHtml(incident.id)}</p><p>${escapeHtml(incident.description ?? 'No description recorded.')}</p><div class="notice">RescueNet demonstrates how a classified emergency uses a modeled network to notify departments and receive acknowledgments before resources are coordinated. It uses the saved Packet Tracer configuration and a diagnostic ICMP reachability proxy. No real emergency messages or native Packet Tracer packets were transmitted.</div><h2>Saved topology and current department status</h2>${diagramSvg || '<p>Topology illustration unavailable in this browser capture.</p>'}<h2>Recorded communication evidence</h2><p class="muted">Simulation time is separate from the UTC time at which each event was recorded. Routing cost is a model cost, not elapsed time.</p><div style="overflow:auto"><table><thead><tr><th>Direction</th><th>Department</th><th>Endpoints</th><th>Logical route</th><th>Physical links</th><th>Path</th><th>Cost</th><th>Outcome</th><th>Topology</th><th>Recorded</th></tr></thead><tbody>${communications || '<tr><td colspan="10">No communication attempt has been recorded.</td></tr>'}</tbody></table></div><h2>Resource allocations and releases</h2><table><thead><tr><th>Department</th><th>Unit type</th><th>Units</th><th>Status</th><th>Released</th></tr></thead><tbody>${allocationRows || '<tr><td colspan="5">No resources were allocated.</td></tr>'}</tbody></table><p>Educational simulation only. The saved topology provenance has runtime_verified=false.</p></html>`
}

function sessionReportDocument(incidents: IncidentDetail[], events: EventItem[], diagramSvg: string): string {
  const incidentRows = incidents.map((incident) => `<tr><td>${escapeHtml(shortId(incident.id))}</td><td>${escapeHtml(labelFor(INCIDENT_TYPE_LABELS, incident.type))}</td><td>${escapeHtml(labelFor(DEPARTMENT_NAMES, incident.site))}</td><td>${escapeHtml(labelFor(SEVERITY_LABELS, incident.severity))}</td><td>${escapeHtml(labelFor(STATUS_LABELS, incident.status))}</td><td>${escapeHtml(incident.notifications.map((item) => labelFor(DEPARTMENT_NAMES, item.department_id)).join(', ') || 'None')}</td></tr>`).join('')
  const allocations = incidents.flatMap((incident) => incident.allocations.map((allocation) => `<tr><td>${escapeHtml(shortId(incident.id))}</td><td>${escapeHtml(labelFor(DEPARTMENT_NAMES, allocation.department_id))}</td><td>${escapeHtml(labelFor({ ambulance: 'Ambulance', patrol: 'Patrol', fire_engine: 'Fire engine', rescue_team: 'Rescue team' }, allocation.resource_kind))}</td><td>${allocation.units}</td><td>${escapeHtml(allocation.status)}</td><td>${escapeHtml(allocation.released_at ?? 'Not released')}</td></tr>`)).join('')
  const rows = communicationRows(events, incidents)
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>RescueNet session report</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:32px auto;padding:0 20px;color:#171717}h1,h2{line-height:1.15}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #777;padding:7px;text-align:left;overflow-wrap:anywhere}th{background:#eee}svg{max-width:100%;height:auto;border:1px solid #555}.notice{border:2px solid;padding:14px}.muted{color:#444}</style><h1>RescueNet session report</h1><p>${incidents.length} incidents · ${events.length} recorded session events</p><div class="notice">RescueNet demonstrates how an emergency is classified, how modeled notifications and acknowledgments use a saved network configuration, and how confirmed resources coordinate the response. Communications are modeled with a diagnostic ICMP reachability proxy. No real emergency messages or native Packet Tracer packets were transmitted.</div><h2>Incident overview</h2><table><thead><tr><th>Incident</th><th>Type</th><th>Location</th><th>Severity</th><th>Status</th><th>Required departments</th></tr></thead><tbody>${incidentRows || '<tr><td colspan="6">No incidents were recorded.</td></tr>'}</tbody></table><h2>Saved topology illustration</h2><p class="muted">This shows the selected incident marker against current session link state. Past route evidence below retains its recorded revision; current link state is not used as historical evidence.</p>${diagramSvg || '<p>Topology illustration unavailable in this browser capture.</p>'}<h2>Recorded communications</h2><p class="muted">Simulation time is separate from UTC event time. Routing cost is a model weight, not elapsed time.</p><div style="overflow:auto"><table><thead><tr><th>Direction</th><th>Department</th><th>Endpoints</th><th>Logical route</th><th>Physical links</th><th>Path</th><th>Cost</th><th>Outcome</th><th>Topology</th><th>Recorded</th></tr></thead><tbody>${rows || '<tr><td colspan="10">No communication attempts were recorded.</td></tr>'}</tbody></table></div><h2>Resources and releases</h2><table><thead><tr><th>Incident</th><th>Department</th><th>Unit type</th><th>Units</th><th>Status</th><th>Released</th></tr></thead><tbody>${allocations || '<tr><td colspan="6">No resources were allocated.</td></tr>'}</tbody></table><p>Saved topology provenance has runtime_verified=false.</p></html>`
}

export function IncidentNetworkView({ incidentId, playbackRequest = 0 }: { incidentId?: string; playbackRequest?: number }) {
  const { session, handleAuthError } = useSession()
  const sid = session?.id
  const [selectedId, setSelectedId] = useState(incidentId ?? '')
  const [selectedCommunicationId, setSelectedCommunicationId] = useState('')
  const [autoPlayId, setAutoPlayId] = useState('')
  const [autoPlayToken, setAutoPlayToken] = useState(0)
  const [playAll, setPlayAll] = useState(false)
  const [presentation, setPresentation] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)
  const presentationRef = useRef<HTMLDialogElement>(null)
  const diagramRef = useRef<HTMLDivElement>(null)
  const [revealOnPlay, setRevealOnPlay] = useState(false)
  const playbackSeen = useRef(playbackRequest)
  const playbackPending = useRef(false)

  useEffect(() => setSelectedId(incidentId ?? ''), [incidentId])
  const incidentsQuery = useQuery({
    queryKey: sKey(sid, 'incident-network-incidents'),
    queryFn: ({ signal }) => allSessionIncidents(signal),
    enabled: Boolean(sid),
  })
  const selectedIncident = selectedId || incidentsQuery.data?.find((item) => !['resolved', 'cancelled'].includes(item.status))?.id || incidentsQuery.data?.[0]?.id || ''
  const detailQuery = useQuery({
    queryKey: sKey(sid, 'incident-network-detail', selectedIncident),
    queryFn: ({ signal }) => getIncident(selectedIncident, signal),
    enabled: Boolean(sid && selectedIncident),
  })
  const topologyQuery = useQuery({
    queryKey: ['network-snapshot'],
    queryFn: ({ signal }) => topology({ signal }),
  })
  const topologyStateQuery = useQuery({
    queryKey: sKey(sid, 'topology-state'),
    queryFn: ({ signal }) => getTopologyState(signal),
    enabled: Boolean(sid),
  })
  const departmentsQuery = useQuery({
    queryKey: sKey(sid, 'departments'),
    queryFn: ({ signal }) => listDepartments(signal),
    enabled: Boolean(sid),
  })
  const eventsQuery = useQuery({
    queryKey: sKey(sid, 'incident-network-events'),
    queryFn: ({ signal }) => allSessionEvents(signal),
    enabled: Boolean(sid),
  })
  useEffect(() => {
    for (const error of [incidentsQuery.error, detailQuery.error, topologyQuery.error, topologyStateQuery.error, departmentsQuery.error, eventsQuery.error]) {
      if (error) handleAuthError(error)
    }
  }, [incidentsQuery.error, detailQuery.error, topologyQuery.error, topologyStateQuery.error, departmentsQuery.error, eventsQuery.error, handleAuthError])

  const incident = detailQuery.data
  const snapshot = topologyQuery.data
  const allEvents = eventsQuery.data ?? []
  const events = useMemo(() => allEvents.filter((event) => event.incident_id === selectedIncident), [allEvents, selectedIncident])
  const communications = useMemo(() => incident && snapshot ? communicationsFor(incident, allEvents, snapshot) : [], [incident, allEvents, snapshot])
  const selectedCommunication = communications.find((item) => item.id === selectedCommunicationId) ?? communications.at(-1) ?? null
  const departments = departmentsQuery.data ?? []
  const reserved = new Map<string, number>()
  for (const allocation of incident?.allocations ?? []) if (allocation.status === 'active') reserved.set(allocation.department_id, (reserved.get(allocation.department_id) ?? 0) + allocation.units)
  const markers = departments.map((department) => {
    const notification = incident?.notifications.find((item) => item.department_id === department.id)
    return {
      id: department.id,
      required: Boolean(notification),
      notificationStatus: notification?.status,
      reachability: department.reachability,
      available: department.available,
      capacity: department.capacity,
      reserved: reserved.get(department.id) ?? 0,
      responding: incident?.status === 'responding',
    }
  })

  useEffect(() => {
    if (playbackRequest > 0 && playbackRequest !== playbackSeen.current) {
      playbackSeen.current = playbackRequest
      playbackPending.current = true
    }
    if (!playbackPending.current || eventsQuery.isFetching || !eventsQuery.data || !communications.length) return
    const newest = communications.at(-1)
    if (!newest?.walkthrough) {
      playbackPending.current = false
      return
    }
    setSelectedCommunicationId(newest.id)
    setPlayAll(false)
    setRevealOnPlay(false)
    setAutoPlayId(newest.id)
    setAutoPlayToken((value) => value + 1)
    playbackPending.current = false
  }, [playbackRequest, eventsQuery.isFetching, eventsQuery.data, communications])

  useEffect(() => {
    if (!presentation) return
    const root = presentationRef.current
    root?.focus()
    return () => {
      const trigger = document.querySelector<HTMLElement>('[data-presentation-trigger="true"]')
      trigger?.focus()
    }
  }, [presentation])

  function selectIncident(id: string) {
    setSelectedId(id)
    setSelectedCommunicationId('')
    setAutoPlayId('')
    setPlayAll(false)
    playbackPending.current = false
  }

  function advancePlayAll() {
    const currentIndex = communications.findIndex((item) => item.id === selectedCommunication?.id)
    const next = communications.slice(currentIndex + 1).find((item) => item.walkthrough)
    if (!next) {
      setPlayAll(false)
      return
    }
    setSelectedCommunicationId(next.id)
    setAutoPlayId(next.id)
    setAutoPlayToken((value) => value + 1)
  }

  function replaySelected() {
    if (!selectedCommunication?.walkthrough) return
    setRevealOnPlay(true)
    setAutoPlayId(selectedCommunication.id)
    setAutoPlayToken((value) => value + 1)
  }

  function downloadReport() {
    if (!incident) return
    const svg = diagramRef.current?.querySelector('svg')?.cloneNode(true) as SVGSVGElement | undefined
    if (svg) {
      svg.setAttribute('width', '1200')
      svg.setAttribute('height', '640')
      svg.style.maxWidth = '100%'
    }
    const html = reportDocument(incident, events, svg ? new XMLSerializer().serializeToString(svg) : '')
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `rescuenet-incident-${shortId(incident.id)}.html`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function downloadSessionReport() {
    if (!incidentsQuery.data?.length) return
    setReportError(null)
    try {
      const details = await Promise.all(incidentsQuery.data.map((item) => item.id === incident?.id ? Promise.resolve(incident) : getIncident(item.id)))
      const svg = diagramRef.current?.querySelector('svg')?.cloneNode(true) as SVGSVGElement | undefined
      if (svg) {
        svg.setAttribute('width', '1200')
        svg.setAttribute('height', '640')
        svg.style.maxWidth = '100%'
      }
      const html = sessionReportDocument(details, allEvents, svg ? new XMLSerializer().serializeToString(svg) : '')
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'rescuenet-session-report.html'
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      if (handleAuthError(error)) return
      setReportError(describeApiError(error))
    }
  }

  const recovery = incident && deliveryRecovery(incident.notifications, departments)
  const activeNext = !incident ? 'Loading current incident state.' : incident.status === 'resolved' || incident.status === 'cancelled'
    ? `Completed. ${incident.allocations.filter((allocation) => allocation.status === 'released').reduce((sum, allocation) => sum + allocation.units, 0)} resource units released.`
    : incident.notifications.some((item) => item.status === 'pending')
      ? 'Next: send emergency notifications. Classification selected the departments shown on the map.'
      : recovery
        ? recovery
        : incident.notifications.some((item) => item.status === 'delivered')
          ? `Next: acknowledge ${labelFor(DEPARTMENT_NAMES, incident.notifications.find((item) => item.status === 'delivered')?.department_id ?? '')}. Delivery and the return acknowledgment are separate communications.`
          : incident.notifications.some((item) => item.status !== 'acknowledged')
            ? 'Next: wait for or retry the department acknowledgment.'
            : incident.status === 'responding'
              ? 'Next: resolve the emergency when the exercise is complete.'
              : 'Next: allocate the confirmed resources, then mark units responding.'

  if (!session) return null
  if (incidentsQuery.isPending || topologyQuery.isPending) {
    return <section className="panel incident-network-view"><StateNotice kind="loading" title="Preparing incident network view" message="Loading this session’s incidents and the saved 36-device topology." /></section>
  }
  if (incidentsQuery.isError || topologyQuery.isError) {
    const error = incidentsQuery.error ?? topologyQuery.error
    return <section className="panel incident-network-view"><StateNotice kind="error" title="Incident network view unavailable" message={error ? describeApiError(error) : 'Could not load the incident network view.'} action={<button type="button" onClick={() => { void incidentsQuery.refetch(); void topologyQuery.refetch() }}>Retry</button>} /></section>
  }

  const firstPlayable = communications.find(item => item.walkthrough)
  const playAllButton = (
    <button type="button" disabled={!firstPlayable} onClick={() => {
      if (!firstPlayable) return
      setRevealOnPlay(true)
      setPlayAll(true)
      setSelectedCommunicationId(firstPlayable.id)
      setAutoPlayId(firstPlayable.id)
      setAutoPlayToken(value => value + 1)
    }}>
      Play all communications
    </button>
  )

  const presentationKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') { setPresentation(false); return }
    if (event.key !== 'Tab' || !presentation) return
    const focusable = [...(presentationRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],select,[tabindex="0"]') ?? [])]
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable.at(-1)
    if (event.shiftKey && (document.activeElement === first || document.activeElement === presentationRef.current)) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  return (
    <dialog open
      ref={presentationRef}
      className={`panel incident-network-view stack-md ${presentation ? 'incident-network-presentation' : ''}`}
      aria-labelledby="incident-network-heading"
      aria-modal={presentation ? true : undefined}
      aria-label={presentation ? 'Incident network presentation mode' : undefined}
      tabIndex={presentation ? -1 : undefined}
      onKeyDown={presentationKeys}
    >
      <div className="incident-network-heading panel-head">
        <div>
          <h2 id="incident-network-heading">{presentation ? 'Incident network presentation mode' : 'Incident network view'}</h2>
          <p className="meta-line">{presentation
            ? firstPlayable
              ? 'Choose Play all communications to watch recorded messages and replies without sending another alert.'
              : 'This view shows the incident on the map, and you can replay messages here once you send an alert.'
            : 'The emergency uses modeled communication paths through the saved 36-device, 34-link topology.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-presentation-trigger="true" aria-pressed={presentation} onClick={() => setPresentation(!presentation)}>{presentation ? 'Exit presentation' : 'Presentation mode'}</button>
          {presentation && firstPlayable && playAllButton}
          {incident && <button type="button" onClick={downloadReport}>Download incident report</button>}
          {!incidentId && incident && <button type="button" onClick={() => void downloadSessionReport()}>Download session report</button>}
        </div>
      </div>
      {reportError && <StateNotice kind="error" title="Could not prepare session report" message={reportError} />}
      {!incidentId && incidentsQuery.data?.length ? <section className="incident-network-overview" aria-labelledby="incident-network-overview-heading"><h3 id="incident-network-overview-heading">Active incident overview</h3><div>{incidentsQuery.data.filter((item) => !['resolved', 'cancelled'].includes(item.status)).map((item) => <button key={item.id} type="button" aria-pressed={selectedIncident === item.id} onClick={() => selectIncident(item.id)}><strong>{labelFor(SEVERITY_LABELS, item.severity)} · {labelFor(INCIDENT_TYPE_LABELS, item.type)}</strong><span>{labelFor(DEPARTMENT_NAMES, item.site)} · {labelFor(STATUS_LABELS, item.status)} · {shortId(item.id)}</span></button>)}</div>{incidentsQuery.data.every((item) => ['resolved', 'cancelled'].includes(item.status)) && <p className="meta-line">No active incidents. Use the selector to replay a completed incident.</p>}</section> : null}
      {incidentsQuery.data?.length ? (
        <div className="incident-network-controls field-inline">
          {!incidentId && <label htmlFor="network-incident-select">Incident <select id="network-incident-select" value={selectedIncident} onChange={(event) => selectIncident(event.target.value)}>{incidentsQuery.data.map((item) => <option key={item.id} value={item.id}>{labelFor(INCIDENT_TYPE_LABELS, item.type)} · {labelFor(DEPARTMENT_NAMES, item.site)} · {labelFor(STATUS_LABELS, item.status)} · {shortId(item.id)}</option>)}</select></label>}
          <Link className="btn-link" to={selectedIncident ? `/incidents/${selectedIncident}` : '/command'}>Open workflow</Link>
          <Link className="btn-link" to="/network">Manage modeled links</Link>
        </div>
      ) : (
        <StateNotice kind="empty" title="Report an emergency to begin" message="Submit or generate an incident above to display required departments here." />
      )}
      {incident && snapshot && (
        <>
          <div className="incident-network-next" role="status"><strong>Next action</strong><p>{activeNext}</p></div>
          {detailQuery.isError && <StateNotice kind="error" title="Could not load selected incident" message={describeApiError(detailQuery.error)} action={<button type="button" onClick={() => void detailQuery.refetch()}>Retry</button>} />}
          {eventsQuery.isError && <StateNotice kind="error" title="Historical event pages unavailable" message={`${describeApiError(eventsQuery.error)}. Existing incident detail is still available; older attempts may be missing.`} action={<button type="button" onClick={() => void eventsQuery.refetch()}>Retry event history</button>} />}
          <div className="incident-network-summary">
            <span className="incident-network-status"><strong>{labelFor(SEVERITY_LABELS, incident.severity)} · {labelFor(STATUS_LABELS, incident.status)}</strong></span>
            <span><strong>Location</strong> · {labelFor(DEPARTMENT_NAMES, incident.site)}</span>
            <span><strong>Departments selected by classification</strong> · {incident.notifications.map((item) => labelFor(DEPARTMENT_NAMES, item.department_id)).join(', ') || 'None recorded'}</span>
            <span><strong>Communication records</strong> · {communications.length} across {new Set(communications.map((item) => item.department)).size} department(s)</span>
          </div>
          <div className="incident-network-layout">
            <div className="incident-network-map" ref={diagramRef}>
              <Diagram
                key={`${selectedIncident}-${topologyStateQuery.data?.topology_revision ?? 0}`}
                snapshot={snapshot}
                disabled={topologyStateQuery.data?.disabled_links ?? []}
                incidentMarker={{ site: incident.site, severity: incident.severity, status: incident.status as IncidentStatus }}
                departmentMarkers={markers}
              />
              <div className="incident-network-legend"><span>Red marker: incident location</span><span>Yellow ring: required department</span><span>Red dashed cable: disabled now</span><span>Reserved units: confirmed active allocation</span></div>
              {topologyStateQuery.data && (
                <details className="fact-disclosure">
                  <summary>Network model & revision facts</summary>
                  <p className="meta-line">Current topology revision {topologyStateQuery.data.topology_revision} · {topologyStateQuery.data.disabled_links.length ? `Disabled now: ${topologyStateQuery.data.disabled_links.join(', ')}` : 'All modeled links enabled now'} · Older messages keep their own recorded revision.</p>
                </details>
              )}
            </div>
            <aside className="incident-network-explainer" aria-live="polite">
              <h3>Why these departments?</h3>
              <p>Classification selected {incident.notifications.length ? incident.notifications.map((item) => labelFor(DEPARTMENT_NAMES, item.department_id)).join(', ') : 'no departments'} for this report.</p>
              <h3>What the network shows</h3>
              <p>Notifications travel from HTTP toward each department endpoint; replies use a separate return check.</p>
              <details className="fact-disclosure"><summary>What the model means</summary><p>Route cost is a path weight, not elapsed seconds. Communications use a diagnostic ICMP proxy on the saved topology with no real alerts sent.</p></details>
              {topologyStateQuery.data?.disabled_links.length ? <StateNotice kind="warning" title="Link changes affect this whole session" message={`Currently disabled: ${topologyStateQuery.data.disabled_links.join(', ')}. Restore links in Network Explorer when done.`} /> : <p className="meta-line">Disable link-26 in Network Explorer to test backup routing.</p>}
            </aside>
          </div>
          <section className="incident-communication" aria-labelledby="incident-communications-heading">
            <div className="panel-head"><div><h3 id="incident-communications-heading">Recorded communication playback</h3><p className="meta-line">Pending notifications remain pending. Reporting, classification, allocation and resolution do not create packet movement.</p></div><div className="flex flex-wrap gap-2">{!presentation && playAllButton}<button type="button" disabled={!selectedCommunication?.walkthrough} onClick={replaySelected}>Replay communication</button></div></div>
            {eventsQuery.isPending ? <StateNotice kind="loading" title="Loading complete event history" message="Fetching the session’s paginated event history before showing prior delivery attempts." /> : communications.length === 0 ? <StateNotice kind="empty" title="No modeled communication recorded yet" message="Send notifications from the incident workflow. A packet animation appears only after the backend confirms and records a route." /> : (
              <>
                <div className="incident-communication-picker">
                  <label htmlFor="communication-select">Recorded communication<select id="communication-select" value={selectedCommunication?.id ?? ''} onChange={(event) => { setSelectedCommunicationId(event.target.value); setAutoPlayId(''); setPlayAll(false) }}>{communications.map((item) => <option key={item.id} value={item.id}>#{item.event.event_seq} · {item.direction === 'delivery' ? 'Message to' : 'Reply from'} {labelFor(DEPARTMENT_NAMES, item.department)} · {statusLabel[item.status] ?? item.status} · {formatUtc(item.event.created_at)}</option>)}</select></label>
                  <p className="meta-line">{events.length} events loaded for this incident, in event-sequence order. Replay shows when each message was recorded.</p>
                </div>
                {selectedCommunication && (
                  <>
                    <div className="incident-communication-summary" aria-live="polite">
                      <span><strong>From</strong> · {selectedCommunication.trace.trace.origin}</span>
                      <span><strong>To</strong> · {selectedCommunication.trace.trace.destination}</span>
                      <span><strong>Outcome</strong> · {statusLabel[selectedCommunication.status] ?? selectedCommunication.status}</span>
                      <span><strong>Path</strong> · {pathLabel(selectedCommunication.trace.trace.path_class)}</span>
                      <span><strong>Modeled routing cost</strong> · {selectedCommunication.trace.trace.route_cost ?? 'Unavailable'} · not elapsed time</span>
                    </div>
                    <details className="incident-communication-details">
                      <summary>Technical route and timing details</summary>
                      <div className="incident-communication-facts">
                        <span><strong>Logical route</strong> · {selectedCommunication.trace.trace.logical_path.join(' → ') || 'Unavailable'}</span>
                        <span><strong>Recorded physical links</strong> · {selectedCommunication.trace.trace.physical_links.join(' → ') || 'None'}</span>
                        <span><strong>Topology revision</strong> · {selectedCommunication.trace.trace.topology_revision}</span>
                        <span><strong>Simulation time</strong> · {formatSimTime(selectedCommunication.event.simulated_s)}</span>
                        <span><strong>Recorded UTC</strong> · {formatUtc(selectedCommunication.event.created_at)}</span>
                      </div>
                    </details>
                  </>
                )}
                {selectedCommunication?.walkthrough ? <Player key={selectedCommunication.id} network trace={selectedCommunication.walkthrough} snapshot={snapshot} historical={false} recordedCommunication revealOnPlay={revealOnPlay} parameters={`${selectedCommunication.direction === 'delivery' ? 'Message to' : 'Reply from'} ${labelFor(DEPARTMENT_NAMES, selectedCommunication.department)} · ${formatUtc(selectedCommunication.event.created_at)} · ${statusLabel[selectedCommunication.status] ?? selectedCommunication.status}`} recalculate={() => void eventsQuery.refetch()} autoPlayToken={autoPlayId === selectedCommunication.id ? autoPlayToken : undefined} onAutoPlayStart={() => setAutoPlayId('')} onComplete={() => { if (playAll) advancePlayAll() }} /> : <StateNotice kind="warning" title="This record cannot be animated safely" message="Its saved physical link sequence is incomplete or does not validate against the canonical topology. The activity remains available below as historical evidence." />}
              </>
            )}
          </section>
          <section className="incident-network-timeline" aria-labelledby="network-timeline-heading">
            <h3 id="network-timeline-heading">Incident activity timeline</h3>
            {events.length ? <ol>{events.map((event) => { const payload = objectValue(event.payload) ?? {}; const communication = event.event_type.startsWith('notification_'); return <li key={event.id} className={communication ? 'has-communication' : ''}><strong>#{event.event_seq} · {event.event_type.replaceAll('_', ' ')}</strong><span>Recorded {formatUtc(event.created_at)}</span>{typeof payload.department_id === 'string' && <span>{labelFor(DEPARTMENT_NAMES, payload.department_id)} · {labelFor(STATUS_LABELS, String(payload.outcome ?? (event.event_type === 'notification_acknowledged' ? 'acknowledged' : 'recorded')))}</span>}</li> })}</ol> : <p className="meta-line">No session event history loaded yet.</p>}
          </section>
        </>
      )}
      {incidentsQuery.data?.length && snapshot ? <p className="incident-network-provenance">Saved source {snapshot.source.filename} · SHA-256 {snapshot.source.sha256} · runtime_verified=false.</p> : null}
    </dialog>
  )
}
