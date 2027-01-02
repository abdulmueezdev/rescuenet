import { describe, expect, it } from 'vitest'
import type { AnalyticsData } from '../../lib/api'
import { buildAnalyticsCsv, escapeCsvCell } from './csv'

const inc1 = '11111111-1111-4111-8111-111111111111'
const inc2 = '22222222-2222-4222-8222-222222222222'

const sample: AnalyticsData = {
  filters: { from: null, to: null, type: 'medical', status: null },
  metric_scopes: {
    incidents: 'filtered_incident_cohort',
    notifications: 'filtered_incident_cohort',
    delivery_attempts: 'filtered_incident_cohort',
    response_time: 'filtered_incident_cohort',
    communications: 'filtered_incident_cohort',
    departments: 'current_session_state',
  },
  incidents: {
    total: 2,
    resolved_count: 1,
    cancelled_count: 0,
    by_status: {
      reported: 0,
      classified: 0,
      dispatching: 1,
      responding: 0,
      resolved: 1,
      cancelled: 0,
    },
    by_severity: { critical: 1, high: 0, medium: 0, low: 1 },
    by_type: { disaster: 0, fire: 0, security: 0, medical: 2 },
  },
  notifications: {
    total: 2,
    delivered_total: 2,
    awaiting_reply_count: 0,
    replied_count: 2,
    by_status: { pending: 0, delivered: 0, acknowledged: 2, unreachable: 0, blocked: 0 },
  },
  delivery_attempts: {
    total: 2,
    denominator: 2,
    succeeded: 2,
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
    excluded_unresponded_count: 1,
    denominator: 1,
  },
  communications: [
    {
      event_seq: 3,
      incident_id: inc1,
      incident_type: 'medical',
      incident_site: 'hospital',
      incident_location: 'Hospital',
      incident_description: 'North hall',
      notification_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      direction: 'delivery',
      department_id: 'hospital',
      attempt_number: 1,
      outcome: 'delivered',
      origin: 'HTTP',
      destination: 'HOp1',
      path_class: 'primary',
      route_cost: 1,
      topology_revision: 0,
      simulated_s: 0,
      recorded_at: '2026-12-15T15:00:00+00:00',
    },
    {
      event_seq: 7,
      incident_id: inc2,
      incident_type: 'medical',
      incident_site: 'hospital',
      incident_location: 'Hospital',
      incident_description: 'South hall',
      notification_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      direction: 'acknowledgment',
      department_id: 'hospital',
      attempt_number: null,
      outcome: 'acknowledged',
      origin: 'HOp1',
      destination: 'HTTP',
      path_class: 'primary',
      route_cost: 1,
      topology_revision: 0,
      simulated_s: 15,
      recorded_at: '2026-12-15T15:00:15+00:00',
    },
  ],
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
  it('exports summary metrics, notification truth, and per-communication attribution', () => {
    const csv = buildAnalyticsCsv(sample)
    expect(csv).toContain('section,metric,value,notes\r\n')
    expect(csv).toContain('provenance,runtime_verified,false,Native Packet Tracer check')
    expect(csv).toContain(
      'cohort,delivery_success_rate,100.0%,2 delivered / 2 attempts (0 failed)',
    )
    expect(csv).toContain('cohort,notifications_delivered_total,2,')
    expect(csv).toContain('cohort,notifications_replies_received,2,')
    expect(csv).toContain('cohort,notifications_awaiting_reply,0,')
    expect(csv).toContain('cohort,average_response_sim_s,15,Included 1; excluded 1')
    expect(csv).toContain(
      'department_current_state,Hospital,4/4 ambulance,modeled_reachable; cost=1; backup=false',
    )
    expect(csv).toContain(
      '\r\n\r\ncommunication_detail,event_seq,incident_id,incident_short_id,incident_type,incident_location,incident_description,direction,department,attempt_number,outcome,origin,destination,path_class,route_cost,topology_revision,simulated_s,recorded_at\r\n',
    )
    expect(csv).toContain(
      `communication,3,${inc1},11111111,medical,Hospital,North hall,delivery,hospital,1,delivered,HTTP,HOp1,primary,1,0,0,2026-12-15T15:00:00+00:00`,
    )
    expect(csv).toContain(
      `communication,7,${inc2},22222222,medical,Hospital,South hall,acknowledgment,hospital,,acknowledged,HOp1,HTTP,primary,1,0,15,2026-12-15T15:00:15+00:00`,
    )
  })

  it('uses em dash and No attempts yet for zero attempts and Unavailable for null response time', () => {
    const csv = buildAnalyticsCsv({
      ...sample,
      incidents: { ...sample.incidents, total: 0, resolved_count: 0 },
      communications: [],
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
    expect(csv).toContain('cohort,delivery_success_rate,—,No attempts yet')
    expect(csv).toContain('cohort,average_response_sim_s,Unavailable,Included 0; excluded 0')
    expect(csv).toContain('communication_detail,event_seq,incident_id')
    expect(csv).not.toContain('\r\ncommunication,')
  })

  it('escapes formula injection prefixes and RFC 4180 delimiters across cells', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1")
    expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc")
    expect(escapeCsvCell('-cmd|calc')).toBe("'-cmd|calc")
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(escapeCsvCell('\t=cmd')).toBe('"\'\t=cmd"')
    expect(escapeCsvCell('\r=cmd')).toBe('"\'\r=cmd"')
    expect(escapeCsvCell('\n=cmd')).toBe('"\'\n=cmd"')
    expect(escapeCsvCell(' =HYPERLINK("http://x")')).toBe('"\' =HYPERLINK(""http://x"")"')
    expect(escapeCsvCell('safe, "quoted"\nline')).toBe('"safe, ""quoted""\nline"')
    expect(escapeCsvCell(-42.5)).toBe('-42.5')
    expect(escapeCsvCell(0)).toBe('0')

    const injected = buildAnalyticsCsv({
      ...sample,
      communications: [
        {
          ...sample.communications[0],
          incident_description: '=cmd|\' /C calc\'!A0, "x"',
          incident_location: '+Hospital',
          origin: '\t=HTTP',
          destination: '@HOp1',
        },
      ],
    })
    expect(injected).toContain('"\'=cmd|\' /C calc\'!A0, ""x"""')
    expect(injected).toContain("'+Hospital")
    expect(injected).toContain('"\'\t=HTTP"')
    expect(injected).toContain("'@HOp1")
  })
})
