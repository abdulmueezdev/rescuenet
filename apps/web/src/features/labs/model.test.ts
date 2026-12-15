import { expect, it } from 'vitest'
import { historical, move, recordedWalkthrough, type RecordedDeliveryTrace } from './model'
import type { AckTrace, Snapshot } from '../../lib/api'
it('clamps single-message, next and previous positions', () => {
  expect(move(0, 1, 1)).toBe(0)
  expect(move(0, -1, 4)).toBe(0)
  expect(move(2, 1, 4)).toBe(3)
  expect(move(3, 1, 4)).toBe(3)
  expect(move(2, -1, 4)).toBe(1)
})
it('requires a matching snapshot, revision and unchanged request for current playback', () => {
  const trace = {
    topology_revision: 2,
    model_provenance: {
      source: 'educational_simulation',
      snapshot_source: 'cnproject.pkt',
      snapshot_sha256: 'digest',
      runtime_verified: false,
      backbone_illustrative_cost: 1,
      backup_observed_cost: 100,
    },
  } as const
  expect(historical(trace, 2, 'digest', false)).toBe(false)
  expect(historical(trace, 3, 'digest', false)).toBe(true)
  expect(historical(trace, 2, 'different', false)).toBe(true)
  expect(historical(trace, 2, 'digest', true)).toBe(true)
  expect(historical(trace, undefined, undefined, false)).toBe(true)
})

const routeSnapshot = {
  source: { filename: 'cnproject.pkt', sha256: 'saved-digest' },
  nodes: [
    { id: 'HTTP', type: 'Server' },
    { id: 'CentralSwitch', type: 'Switch' },
    { id: 'CentralRouter', type: 'Router' },
    { id: 'HRouter', type: 'Router' },
    { id: 'HOp1', type: 'Pc' },
  ],
  links: [
    { id: 'a', source: 'HTTP', target: 'CentralSwitch', cable_type: 'Copper' },
    { id: 'b', source: 'CentralSwitch', target: 'CentralRouter', cable_type: 'Copper' },
    { id: 'c', source: 'CentralRouter', target: 'HRouter', cable_type: 'Fiber' },
    { id: 'd', source: 'HRouter', target: 'HOp1', cable_type: 'Copper' },
  ],
} as unknown as Snapshot

it('plays a forward trace only across its recorded validated physical links', () => {
  const trace: RecordedDeliveryTrace = {
    origin: 'HTTP',
    destination: 'HOp1',
    topology_revision: 1,
    outcome: 'delivered',
    reason: 'modeled_route_permitted',
    logical_path: ['CentralRouter', 'HRouter'],
    physical_nodes: [],
    physical_links: ['a', 'b', 'c', 'd'],
    route_cost: 1,
    uses_backup: false,
  }
  const playback = recordedWalkthrough({ kind: 'delivery', trace }, routeSnapshot)
  expect(playback?.steps.flatMap((step) => step.links)).toEqual(['a', 'b', 'c', 'd'])
  expect(playback?.steps[0].nodes).toEqual(['HTTP', 'CentralSwitch'])
  expect(playback?.disabled_links_known).toBe(false)
  expect(recordedWalkthrough({ kind: 'delivery', trace: { ...trace, physical_links: ['a', 'c'] } }, routeSnapshot)).toBeNull()
})

it('keeps acknowledgment on its separately recorded return route and stops failed delivery short', () => {
  const acknowledgment: AckTrace = {
    origin: 'HOp1',
    destination: 'HTTP',
    topology_revision: 1,
    outcome: 'permitted',
    logical_path: ['HRouter', 'CentralRouter'],
    physical_nodes: ['HOp1', 'HRouter', 'CentralRouter', 'CentralSwitch', 'HTTP'],
    physical_links: ['d', 'c', 'b', 'a'],
    route_cost: 1,
    path_class: 'primary',
    uses_backup: false,
    simulated_s: 0,
    recorded_at: '2026-12-15T00:00:00Z',
    proxy_protocol: 'icmp',
    proxy_note: 'Modeled return reachability.',
  }
  expect(recordedWalkthrough({ kind: 'acknowledgment', trace: acknowledgment }, routeSnapshot)?.steps.map((step) => step.links[0])).toEqual(['d', 'c', 'b', 'a'])
  const failed = recordedWalkthrough({
    kind: 'delivery',
    trace: {
      origin: 'HTTP',
      destination: 'HOp1',
      topology_revision: 1,
      outcome: 'unreachable',
      reason: 'no_route',
      logical_path: [],
      physical_nodes: ['HTTP', 'CentralSwitch'],
      physical_links: ['a'],
      route_cost: null,
      uses_backup: false,
    },
  }, routeSnapshot)
  expect(failed?.steps.at(-1)?.decision).toBe('unreachable')
  expect(failed?.steps.at(-1)?.nodes).toEqual(['HTTP', 'CentralSwitch'])
})
