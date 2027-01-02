import { describe, expect, it } from 'vitest'
import type { EventItem, IncidentDetail } from '../../lib/api'
import { buildSessionReportHtml } from './sessionReport'

function makeIncident(id: string, description: string | null): IncidentDetail {
  return {
    id,
    type: 'medical',
    site: 'hospital',
    affected_count: 100,
    immediate_danger: true,
    hazard_active: true,
    infrastructure_blocked: true,
    score: 10,
    severity: 'critical',
    score_breakdown: [],
    description,
    scenario: null,
    status: 'dispatching',
    version: 3,
    reported_sim_s: 0,
    responded_sim_s: null,
    resolved_sim_s: null,
    created_at: '2026-12-15T15:00:00Z',
    updated_at: '2026-12-15T15:00:00Z',
    notifications: [],
    timeline: [],
    allocations: [],
  }
}

describe('buildSessionReportHtml', () => {
  it('attributes communication rows to distinct incidents and locations', () => {
    const inc1 = makeIncident('aaaaaaaa-1111-4111-8111-111111111111', 'North hall')
    const inc2 = makeIncident('bbbbbbbb-2222-4222-8222-222222222222', 'South hall')
    const events: EventItem[] = [
      {
        id: 'ev-1',
        incident_id: inc1.id,
        event_seq: 3,
        simulated_s: 0,
        created_at: '2026-12-15T15:00:00Z',
        event_type: 'notification_delivery_attempted',
        payload: {
          department_id: 'hospital',
          outcome: 'delivered',
          origin: 'HTTP',
          destination: 'HOp1',
          logical_path: ['CentralRouter', 'HRouter'],
          physical_links: ['link-30', 'link-26'],
          path_class: 'primary',
          route_cost: 1,
          topology_revision: 0,
        },
      },
      {
        id: 'ev-2',
        incident_id: inc2.id,
        event_seq: 7,
        simulated_s: 0,
        created_at: '2026-12-15T15:00:05Z',
        event_type: 'notification_acknowledged',
        payload: {
          department_id: 'hospital',
          ack_trace: {
            origin: 'HOp1',
            destination: 'HTTP',
            logical_path: ['HRouter', 'CentralRouter'],
            physical_links: ['link-26', 'link-30'],
            path_class: 'primary',
            route_cost: 1,
            outcome: 'permitted',
            topology_revision: 0,
          },
        },
      },
    ]

    const html = buildSessionReportHtml([inc1, inc2], events, '')
    expect(html).toContain('<th>Incident</th><th>Location</th><th>Direction</th>')
    expect(html).toContain(
      `<tr data-incident-id="${inc1.id}"><td title="${inc1.id}">aaaaaaaa</td><td>Hospital (North hall)</td><td>Notification</td>`,
    )
    expect(html).toContain(
      `<tr data-incident-id="${inc2.id}"><td title="${inc2.id}">bbbbbbbb</td><td>Hospital (South hall)</td><td>Acknowledgment</td>`,
    )
  })

  it('escapes HTML injection payloads and keeps empty colspan=12', () => {
    const inc = makeIncident(
      'cccccccc-3333-4333-8333-333333333333',
      '<script>alert(1)</script>" onclick="x()',
    )
    const html = buildSessionReportHtml([inc], [], '')
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot; onclick=&quot;x()')
    expect(html).toContain('<tr><td colspan="12">No communication attempts were recorded.</td></tr>')
  })
})
