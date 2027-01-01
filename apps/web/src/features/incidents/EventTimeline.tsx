import { useState } from 'react'
import type { EventItem } from '../../lib/api'
import {
  DEPARTMENT_NAMES,
  EVENT_TYPE_LABELS,
  RESOURCE_LABELS,
  STATUS_LABELS,
  formatSimTime,
  formatUtc,
  labelFor,
} from '../../lib/format'

function summarizePayload(ev: EventItem): string {
  const p = ev.payload
  switch (ev.event_type) {
    case 'classified':
      return `Severity ${p.severity}, score ${p.score} / 11`
    case 'notification_delivery_attempted':
      return `${labelFor(DEPARTMENT_NAMES, String(p.department_id))} #${p.attempt_number}: ${labelFor(STATUS_LABELS, String(p.outcome))} (rev ${p.topology_revision}${p.route_cost !== null && p.route_cost !== undefined ? `, cost ${p.route_cost}` : ''})`
    case 'notification_acknowledged':
      return `${labelFor(DEPARTMENT_NAMES, String(p.department_id))} acknowledged on return path (rev ${p.topology_revision}, cost ${p.route_cost})`
    case 'allocation_created':
      return `${labelFor(DEPARTMENT_NAMES, String(p.department_id))} allocated ${p.units} ${labelFor(RESOURCE_LABELS, String(p.resource_kind))}`
    case 'allocation_released':
      return `${labelFor(DEPARTMENT_NAMES, String(p.department_id))} released ${p.units} ${labelFor(RESOURCE_LABELS, String(p.resource_kind))}`
    case 'incident_resolved':
    case 'incident_cancelled':
      return `Version ${p.version}, released allocations ${p.released_allocations}`
    case 'incident_dispatching':
    case 'incident_responding':
    case 'dispatch_evaluated':
      return `Version ${p.version}`
    default:
      return ''
  }
}

export function EventTimeline({ events }: { events: EventItem[] }) {
  const [newestFirst, setNewestFirst] = useState(false)
  const ordered = newestFirst ? [...events].reverse() : events

  return (
    <div className="stack-md">
      {events.length > 5 && (
        <div className="flex justify-end">
          <button type="button" className="btn-sm" onClick={() => setNewestFirst((v) => !v)}>
            {newestFirst ? 'Show oldest first' : 'Show newest first'}
          </button>
        </div>
      )}
      <ol className="timeline tabular-nums">
        {ordered.map((ev) => {
          const summary = summarizePayload(ev)
          return (
            <li key={ev.id} className="timeline-item">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>
                  #{ev.event_seq} {labelFor(EVENT_TYPE_LABELS, ev.event_type)}
                </strong>
                <span className="meta-line">Sim {formatSimTime(ev.simulated_s)}</span>
              </div>
              {summary && <p className="text-pretty">{summary}</p>}
              <details className="timeline-details">
                <summary>Event details</summary>
                <p>
                  {formatUtc(ev.created_at)} · {ev.id}
                </p>
                <pre className="json-pre">{JSON.stringify(ev.payload, null, 2)}</pre>
              </details>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
