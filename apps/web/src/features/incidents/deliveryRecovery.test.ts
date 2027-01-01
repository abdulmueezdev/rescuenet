import { expect, it } from 'vitest'
import { deliveryRecovery } from './deliveryRecovery'

const failure = { department_id: 'hospital', status: 'unreachable', attempt_count: 1 } as const
const offline = { id: 'hospital', reachability: 'modeled_unreachable' } as const

it('prioritizes a failed delivery over other replies without assuming unknown reachability', () => {
  const delivered = { department_id: 'fire', status: 'delivered', attempt_count: 1 } as const
  expect(deliveryRecovery([delivered, failure], [])).toMatch(/Check the route to Hospital/)
  expect(deliveryRecovery([delivered, failure], [offline])).toMatch(/Restore the route to Hospital/)
})

it('does not ask for another delivery when the attempt limit is reached', () => {
  expect(deliveryRecovery([{ ...failure, status: 'blocked', attempt_count: 5 }], [offline]))
    .toContain('Cancel this incident')
})

it('preserves delivery when only the return route is down', () => {
  const delivered = { ...failure, status: 'delivered' } as const
  expect(deliveryRecovery([delivered], [offline])).toMatch(/Restore the return route from Hospital/)
  expect(deliveryRecovery([delivered], [{ ...offline, reachability: 'modeled_reachable' }])).toBeNull()
})
