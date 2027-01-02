import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { NextActionCard } from '../../components/NextActionCard'
import { TermChip } from '../../components/TermChip'
import { ResourceAllocationTable } from './ResourceAllocationTable'
import type { Department, Incident, IncidentDetail } from '../../lib/api'
import { GLOSSARY_TERMS, PRIMARY_GLOSSARY_KEYS } from '../../lib/glossary'
import {
  cancelConfirmationMessage,
  deriveCommandNextStep,
  deriveIncidentNextStep,
} from './studioModel'

function makeDepartment(overrides: Partial<Department> = {}): Department {
  return {
    id: 'hospital',
    display_name: 'Hospital',
    snapshot_router_id: 'HRouter',
    representative_origin: 'HTTP',
    representative_endpoint: 'HOp1',
    operations_vlan: 11,
    resource_kind: 'ambulance',
    capacity: 4,
    available: 4,
    router_reachable: true,
    endpoint_reachable: true,
    reachability: 'modeled_reachable',
    route_cost: 1,
    uses_backup: false,
    reachability_source: 'educational_simulation',
    ...overrides,
  }
}

function makeIncident(overrides: Partial<IncidentDetail> = {}): IncidentDetail {
  const id = '11111111-1111-1111-1111-111111111111'
  return {
    id,
    type: 'medical',
    site: 'hospital',
    affected_count: 2,
    immediate_danger: false,
    hazard_active: false,
    infrastructure_blocked: false,
    severity: 'low',
    score: 2,
    score_breakdown: [{ reason: 'medical', points: 1 }],
    status: 'classified',
    scenario: 'medical_small',
    description: null,
    reported_sim_s: 0,
    responded_sim_s: null,
    resolved_sim_s: null,
    version: 1,
    created_at: '2027-01-01T00:00:00Z',
    updated_at: '2027-01-01T00:00:00Z',
    notifications: [
      {
        id: 'notif-1',
        incident_id: id,
        department_id: 'hospital',
        status: 'pending',
        required_resources: { ambulance: 1 },
        attempt_count: 0,
        path_trace: null,
        ack_trace: null,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
      },
    ],
    allocations: [],
    timeline: [],
    ...overrides,
  }
}

describe('deriveIncidentNextStep', () => {
  it('guides classified incident to send emergency notifications', () => {
    const step = deriveIncidentNextStep(makeIncident(), [makeDepartment()])
    expect(step.phaseLabel).toBe('CLASSIFIED')
    expect(step.primaryKind).toBe('dispatch')
    expect(step.primaryLabel).toBe('Next: Send emergency notifications →')
    expect(step.summary).toContain('classified automatically')
  })

  it('guides unreachable failed delivery to restore links before confirming receipt', () => {
    const incident = makeIncident({
      status: 'dispatching',
      notifications: [
        {
          ...makeIncident().notifications[0],
          status: 'unreachable',
          attempt_count: 1,
        },
      ],
    })
    const step = deriveIncidentNextStep(incident, [
      makeDepartment({ reachability: 'modeled_unreachable', route_cost: null }),
    ])
    expect(step.phaseLabel).toBe('ACTION NEEDED · ROUTE DOWN')
    expect(step.primaryKind).toBe('network')
    expect(step.primaryLabel).toBe('Next: Restore link in Network →')
  })

  it('guides reachable failed delivery to retry', () => {
    const incident = makeIncident({
      status: 'dispatching',
      notifications: [
        {
          ...makeIncident().notifications[0],
          status: 'unreachable',
          attempt_count: 1,
        },
      ],
    })
    const step = deriveIncidentNextStep(incident, [makeDepartment()])
    expect(step.phaseLabel).toBe('ACTION NEEDED · RETRY')
    expect(step.primaryKind).toBe('retry')
    expect(step.primaryLabel).toBe('Next: Retry delivery to Hospital →')
  })

  it('guides max-attempt failed delivery to cancel', () => {
    const incident = makeIncident({
      status: 'dispatching',
      notifications: [
        {
          ...makeIncident().notifications[0],
          status: 'blocked',
          attempt_count: 5,
        },
      ],
    })
    const step = deriveIncidentNextStep(incident, [makeDepartment()])
    expect(step.phaseLabel).toBe('ACTION NEEDED · LIMIT REACHED')
    expect(step.primaryKind).toBe('cancel')
    expect(step.primaryLabel).toBe('Next: Cancel incident →')
  })

  it('guides delivered notification with offline return path to restore return route', () => {
    const incident = makeIncident({
      status: 'dispatching',
      notifications: [
        {
          ...makeIncident().notifications[0],
          status: 'delivered',
          attempt_count: 1,
        },
      ],
    })
    const step = deriveIncidentNextStep(incident, [
      makeDepartment({ reachability: 'modeled_unreachable', route_cost: null }),
    ])
    expect(step.phaseLabel).toBe('ACTION NEEDED · RETURN DOWN')
    expect(step.primaryKind).toBe('network')
    expect(step.primaryLabel).toBe('Next: Restore return route →')
  })

  it('guides delivered reachable notification to confirm receipt', () => {
    const incident = makeIncident({
      status: 'dispatching',
      notifications: [
        {
          ...makeIncident().notifications[0],
          status: 'delivered',
          attempt_count: 1,
        },
      ],
    })
    const step = deriveIncidentNextStep(incident, [makeDepartment()])
    expect(step.phaseLabel).toBe('DISPATCHING · AWAITING REPLY')
    expect(step.primaryKind).toBe('ack')
    expect(step.primaryLabel).toBe('Next: Confirm receipt from Hospital →')
  })

  it('guides acknowledged shortage to check other incidents', () => {
    const incident = makeIncident({
      status: 'dispatching',
      notifications: [
        {
          ...makeIncident().notifications[0],
          status: 'acknowledged',
          attempt_count: 1,
        },
      ],
    })
    const step = deriveIncidentNextStep(incident, [makeDepartment({ available: 0 })])
    expect(step.phaseLabel).toBe('ACTION NEEDED · SHORTAGE')
    expect(step.primaryKind).toBe('command')
    expect(step.primaryLabel).toBe('Next: Check other incidents →')
  })

  it('guides acknowledged ready incident through allocate, respond, resolve, and terminal', () => {
    const acked = makeIncident({
      status: 'dispatching',
      notifications: [
        {
          ...makeIncident().notifications[0],
          status: 'acknowledged',
          attempt_count: 1,
        },
      ],
    })
    expect(deriveIncidentNextStep(acked, [makeDepartment()]).primaryKind).toBe('allocate')

    const allocated = makeIncident({
      ...acked,
      allocations: [
        {
          id: 'alloc-1',
          incident_id: acked.id,
          department_id: 'hospital',
          resource_kind: 'ambulance',
          units: 1,
          status: 'active',
          created_at: '2027-01-01T00:00:00Z',
          released_at: null,
        },
      ],
    })
    expect(deriveIncidentNextStep(allocated, [makeDepartment()]).primaryKind).toBe('respond')

    const responding = makeIncident({ ...allocated, status: 'responding' })
    expect(deriveIncidentNextStep(responding, [makeDepartment()]).primaryKind).toBe('resolve')

    const resolved = makeIncident({
      ...allocated,
      status: 'resolved',
      allocations: [{ ...allocated.allocations[0], status: 'released', released_at: '2027-01-01T00:01:00Z' }],
    })
    expect(deriveIncidentNextStep(resolved, [makeDepartment()]).phaseLabel).toBe('RESOLVED')
    expect(deriveIncidentNextStep(resolved, [makeDepartment()]).summary).toContain('Released ·')

    const cancelled = makeIncident({ ...resolved, status: 'cancelled' })
    expect(deriveIncidentNextStep(cancelled, [makeDepartment()]).phaseLabel).toBe('CANCELLED')
    expect(deriveIncidentNextStep(cancelled, [makeDepartment()]).primaryKind).toBe('analytics')
  })
})

describe('deriveCommandNextStep', () => {
  it('handles empty, active, disrupted, and completed sessions', () => {
    expect(deriveCommandNextStep([], [], 0).primaryKind).toBe('report')
    const active: Incident = {
      id: '22222222-2222-2222-2222-222222222222',
      type: 'fire',
      site: 'fire',
      affected_count: 3,
      immediate_danger: false,
      hazard_active: false,
      infrastructure_blocked: false,
      severity: 'high',
      score: 5,
      score_breakdown: [],
      status: 'dispatching',
      scenario: 'fire_multi',
      description: null,
      reported_sim_s: 0,
      responded_sim_s: null,
      resolved_sim_s: null,
      version: 1,
      created_at: '2027-01-01T00:00:00Z',
      updated_at: '2027-01-01T00:00:00Z',
    }
    const activeStep = deriveCommandNextStep([active], [], 1)
    expect(activeStep.primaryKind).toBe('incident')
    expect(activeStep.primaryTo).toBe(`/incidents/${active.id}`)

    const disrupted = deriveCommandNextStep([active], ['link-26'], 1)
    expect(disrupted.phaseLabel).toBe('LINK DISRUPTED')

    const done = deriveCommandNextStep([{ ...active, status: 'resolved' }], [], 1)
    expect(done.phaseLabel).toBe('COMPLETE')
    expect(done.primaryKind).toBe('analytics')
  })
})

describe('Studio primitives', () => {
  it('renders NextActionCard with phase badge, one sentence, and one primary CTA', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(NextActionCard, {
          heading: 'Next action',
          phaseLabel: 'CLASSIFIED',
          phaseTone: 'info',
          phaseGlyph: 'route',
          summary: 'Ready to notify Hospital.',
          primaryAction: { label: 'Next: Send emergency notifications →' },
        }),
      ),
    )
    expect(html).toContain('CLASSIFIED')
    expect(html).toContain('Ready to notify Hospital.')
    expect(html.match(/class="pill primary"/g)).toHaveLength(1)
  })

  it('renders accessible TermChip markup for all primary glossary terms', () => {
    for (const term of PRIMARY_GLOSSARY_KEYS) {
      const html = renderToStaticMarkup(createElement(TermChip, { term }))
      expect(html).toContain('aria-expanded="false"')
      expect(html).toContain('role="tooltip"')
      expect(html).toContain(GLOSSARY_TERMS[term])
    }
  })

  it('explains cancel vs resolve and resource release in one concise sentence', () => {
    const withUnits = cancelConfirmationMessage(2)
    expect(withUnits.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(withUnits).toContain('releases all 2 reserved unit(s) once')
    expect(withUnits).toContain('Resolve')
    expect(withUnits).not.toContain('—')

    const noUnits = cancelConfirmationMessage(0)
    expect(noUnits.split(/\s+/).length).toBeLessThanOrEqual(40)
    expect(noUnits).toContain('no units are reserved')
    expect(noUnits).not.toContain('—')
  })
})

describe('Resource status', () => {
  function render(status: 'delivered' | 'acknowledged', available: number) {
    const incident = makeIncident()
    return renderToStaticMarkup(createElement(ResourceAllocationTable, {
      notifications: incident.notifications.map(n => ({ ...n, status })),
      allocations: [],
      departments: [makeDepartment({ available })],
      incidentStatus: 'dispatching',
    }))
  }

  it('waits for a reply even when the pool is empty', () => {
    const row = render('delivered', 0)
    expect(row).toContain('Waiting for reply')
    expect(row).not.toContain('No units available')
  })

  it('reports unavailable units only after acknowledgment', () => {
    const row = render('acknowledged', 0)
    expect(row).toContain('No units available')
    expect(row).not.toContain('Waiting for reply')
  })
})
