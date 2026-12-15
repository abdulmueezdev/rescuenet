import { expect, it } from 'vitest'
import { move, historical } from './model'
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
