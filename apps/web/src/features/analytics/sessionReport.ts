import type { EventItem, IncidentDetail } from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  INCIDENT_TYPE_LABELS,
  RESOURCE_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  labelFor,
  shortId,
} from '../../lib/format'

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  )
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : []
}

function pathLabel(path: unknown): string {
  switch (path) {
    case 'primary':
      return 'Primary'
    case 'backup':
      return 'Backup'
    case 'local':
      return 'Local'
    case 'none':
      return 'No path'
    default:
      return 'Unavailable'
  }
}

function incidentLocationLabel(incident: IncidentDetail | undefined): string {
  if (!incident) return 'Unavailable'
  const site = labelFor(DEPARTMENT_NAMES, incident.site)
  const desc = incident.description?.trim()
  return desc ? `${site} (${desc})` : site
}

function attributedCommunicationRows(events: EventItem[], incidents: IncidentDetail[]): string {
  const byId = new Map(incidents.map((item) => [item.id, item]))
  return events
    .flatMap((event) => {
      if (!event.event_type.startsWith('notification_')) return []
      const payload = objectValue(event.payload) ?? {}
      const ack = event.event_type === 'notification_acknowledged'
      const notificationId =
        typeof payload.notification_id === 'string' ? payload.notification_id : ''
      const incident = event.incident_id ? byId.get(event.incident_id) : undefined
      const notification = incident?.notifications.find((item) => item.id === notificationId)
      const attempt = typeof payload.attempt_number === 'number' ? payload.attempt_number : 0
      const traceValue =
        objectValue(payload.path_trace) ??
        objectValue(payload.ack_trace) ??
        (ack
          ? (notification?.ack_trace ?? null)
          : notification?.path_trace?.attempt_number === attempt
            ? notification.path_trace
            : null) ??
        payload
      const trace = objectValue(traceValue) ?? {}
      const incId = event.incident_id ?? incident?.id ?? ''
      const incLabel = incId ? shortId(incId) : 'Unavailable'
      const locationLabel = incidentLocationLabel(incident)
      return [
        `<tr data-incident-id="${escapeHtml(incId)}"><td title="${escapeHtml(incId)}">${escapeHtml(incLabel)}</td><td>${escapeHtml(locationLabel)}</td><td>${ack ? 'Acknowledgment' : 'Notification'}</td><td>${escapeHtml(payload.department_id ?? notification?.department_id ?? trace.department_id ?? 'Unavailable')}</td><td>${escapeHtml(trace.origin ?? 'Unavailable')} → ${escapeHtml(trace.destination ?? 'Unavailable')}</td><td>${escapeHtml(stringList(trace.logical_path).join(' → ') || 'Unavailable')}</td><td>${escapeHtml(stringList(trace.physical_links).join(' → ') || 'No recorded links')}</td><td>${escapeHtml(pathLabel(trace.path_class))}</td><td>${escapeHtml(trace.route_cost ?? 'Unavailable')}</td><td>${escapeHtml(ack ? 'Acknowledged' : (trace.outcome ?? payload.outcome ?? 'Unavailable'))}</td><td>Rev ${escapeHtml(trace.topology_revision ?? payload.topology_revision ?? 'Unavailable')}</td><td>Sim ${escapeHtml(trace.simulated_s ?? event.simulated_s)} · ${escapeHtml(trace.recorded_at ?? event.created_at)}</td></tr>`,
      ]
    })
    .join('')
}

export function buildSessionReportHtml(
  incidents: IncidentDetail[],
  events: EventItem[],
  diagramSvg: string,
): string {
  const incidentRows = incidents
    .map(
      (incident) =>
        `<tr><td title="${escapeHtml(incident.id)}">${escapeHtml(shortId(incident.id))}</td><td>${escapeHtml(labelFor(INCIDENT_TYPE_LABELS, incident.type))}</td><td>${escapeHtml(labelFor(DEPARTMENT_NAMES, incident.site))}</td><td>${escapeHtml(incident.description ?? '—')}</td><td>${escapeHtml(labelFor(SEVERITY_LABELS, incident.severity))}</td><td>${escapeHtml(labelFor(STATUS_LABELS, incident.status))}</td><td>${escapeHtml(incident.notifications.map((item) => labelFor(DEPARTMENT_NAMES, item.department_id)).join(', ') || 'None')}</td></tr>`,
    )
    .join('')
  const allocations = incidents
    .flatMap((incident) =>
      incident.allocations.map(
        (allocation) =>
          `<tr><td title="${escapeHtml(incident.id)}">${escapeHtml(shortId(incident.id))}</td><td>${escapeHtml(labelFor(DEPARTMENT_NAMES, allocation.department_id))}</td><td>${escapeHtml(labelFor(RESOURCE_LABELS, allocation.resource_kind))}</td><td>${escapeHtml(allocation.units)}</td><td>${escapeHtml(allocation.status)}</td><td>${escapeHtml(allocation.released_at ?? 'Not released')}</td></tr>`,
      ),
    )
    .join('')
  const rows = attributedCommunicationRows(events, incidents)
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>RescueNet session report</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:32px auto;padding:0 20px;color:#171717}h1,h2{line-height:1.15}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #777;padding:7px;text-align:left;overflow-wrap:anywhere}th{background:#eee}svg{max-width:100%;height:auto;border:1px solid #555}.notice{border:2px solid;padding:14px}.muted{color:#444}</style><h1>RescueNet session report</h1><p>${incidents.length} incidents · ${events.length} recorded session events</p><div class="notice">RescueNet demonstrates how an emergency is classified, how modeled notifications and acknowledgments use a saved network configuration, and how confirmed resources coordinate the response. Communications are modeled with a diagnostic ICMP reachability proxy. No real emergency messages or native Packet Tracer packets were transmitted.</div><h2>Incident overview</h2><table><thead><tr><th>Incident</th><th>Type</th><th>Location</th><th>Description</th><th>Severity</th><th>Status</th><th>Required departments</th></tr></thead><tbody>${incidentRows || '<tr><td colspan="7">No incidents were recorded.</td></tr>'}</tbody></table><h2>Saved topology illustration</h2><p class="muted">This shows the selected incident marker against current session link state. Past route evidence below retains its recorded revision; current link state is not used as historical evidence.</p>${diagramSvg || '<p>Topology illustration unavailable in this browser capture.</p>'}<h2>Recorded communications</h2><p class="muted">Simulation time is separate from UTC event time. Routing cost is a model weight, not elapsed time.</p><div style="overflow:auto"><table><thead><tr><th>Incident</th><th>Location</th><th>Direction</th><th>Department</th><th>Endpoints</th><th>Logical route</th><th>Physical links</th><th>Path</th><th>Cost</th><th>Outcome</th><th>Topology</th><th>Recorded</th></tr></thead><tbody>${rows || '<tr><td colspan="12">No communication attempts were recorded.</td></tr>'}</tbody></table></div><h2>Resources and releases</h2><table><thead><tr><th>Incident</th><th>Department</th><th>Unit type</th><th>Units</th><th>Status</th><th>Released</th></tr></thead><tbody>${allocations || '<tr><td colspan="6">No resources were allocated.</td></tr>'}</tbody></table><p>Saved topology provenance has runtime_verified=false.</p></html>`
}
