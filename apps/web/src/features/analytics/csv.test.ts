import { describe, expect, it } from 'vitest'
import type { AnalyticsData } from '../../lib/api'
import { buildAnalyticsCsv } from './csv'

const sample: AnalyticsData = {
  filters: { from: null, to: null, type: 'medical', status: null },
  metric_scopes: {
    incidents: 'filtered_incident_cohort',
    notifications: 'filtered_incident_cohort',
    delivery_attempts: 'filtered_incident_cohort',
    response_time: 'filtered_incident_cohort',
    departments: 'current_session_state',
  },
  incidents: {
    total: 1,
    resolved_count: 1,
    cancelled_count: 0,
    by_status: {
      reported: 0,
      classified: 0,
      dispatching: 0,
      responding: 0,
      resolved: 1,
      cancelled: 0,
    },
    by_severity: { critical: 0, high: 0, medium: 0, low: 1 },
    by_type: { disaster: 0, fire: 0, security: 0, medical: 1 },
  },
  notifications: {
    total: 1,
    by_status: { pending: 0, delivered: 0, acknowledged: 1, unreachable: 0, blocked: 0 },
  },
  delivery_attempts: {
    total: 1,
    denominator: 1,
    succeeded: 1,
    failed: 0,
    unreachable: 0,
    blocked: 0,
    success_rate: 1,
    failure_rate: 0,
    unit: 'attempts',
  },
  response_time: {
    unit: 'simulated_seconds',
    average_sim_s: 15,
    included_count: 1,
    excluded_unresponded_count: 0,
    denominator: 1,
  },
  departments: [
    {
      id: 'hospital',
      display_name: 'Hospital',
      snapshot_router_id: 'HRouter',
      operations_vlan: 11,
      capacity: 4,
      available: 4,
      reachability: 'modeled_reachable',
      router_reachable: true,
      endpoint_reachable: true,
      representative_origin: 'HTTP',
      representative_endpoint: 'HOp1',
      route_cost: 1,
      uses_backup: false,
      reachability_source: 'educational_simulation',
      resource_kind: 'ambulance',
    },
  ],
  topology_revision: 0,
  sim_time_s: 45,
  as_of: '2026-12-15T15:00:00Z',
  source: 'educational_simulation',
  runtime_verified: false,
}

describe('buildAnalyticsCsv', () => {
  it('exports cohort metrics, provenance, and department state with RFC 4180 lines', () => {
    const csv = buildAnalyticsCsv(sample)
    expect(csv).toContain('section,metric,value,notes\r\n')
    expect(csv).toContain('provenance,runtime_verified,false,Native Packet Tracer check')
    expect(csv).toContain('cohort,delivery_success_rate,100.0%,1 succeeded / 1 attempts')
    expect(csv).toContain('cohort,average_response_sim_s,15,Included 1; excluded 0')
    expect(csv).toContain(
      'department_current_state,Hospital,4/4 ambulance,modeled_reachable; cost=1; backup=false',
    )
  })

  it('preserves Unavailable when delivery rate and average response are null', () => {
    const csv = buildAnalyticsCsv({
      ...sample,
      incidents: { ...sample.incidents, total: 0, resolved_count: 0 },
      delivery_attempts: {
        total: 0,
        denominator: 0,
        succeeded: 0,
        failed: 0,
        unreachable: 0,
        blocked: 0,
        success_rate: null,
        failure_rate: null,
        unit: 'attempts',
      },
      response_time: {
        unit: 'simulated_seconds',
        average_sim_s: null,
        included_count: 0,
        excluded_unresponded_count: 0,
        denominator: 0,
      },
    })
    expect(csv).toContain('cohort,delivery_success_rate,Unavailable,0 succeeded / 0 attempts')
    expect(csv).toContain('cohort,average_response_sim_s,Unavailable,Included 0; excluded 0')
  })
})
