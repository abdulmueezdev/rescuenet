import { expect, it } from 'vitest'
import { deviceJob } from './deviceJob'

it.each([
  ['HRouter', 'Router', 'Hospital'],
  ['CentralRouter', 'Router', 'shared services'],
  ['ISP', 'Router', 'outside world'],
  ['PSwitch', 'Switch', 'Police'],
  ['CentralSwitch', 'Switch', 'four teams'],
  ['SSwitch', 'Switch', 'shared services'],
  ['RStaff1', 'Pc', 'Rescue staff'],
  ['FOp2', 'Pc', 'Fire team'],
  ['Power Distribution Device0', 'Power Distribution Device', 'electricity'],
  ['HTTP', 'Server', 'web pages'],
  ['DNS', 'Server', 'website name'],
  ['FTP', 'Server', 'files'],
  ['EMAIL', 'Server', 'mail'],
  ['Internet', 'Server', 'outside RescueNet'],
] as const)('explains %s by its job', (id, type, purpose) => {
  const job = deviceJob({ id, type })
  expect(job).toContain(purpose)
  expect(job).not.toMatch(/undefined|VLAN|interface|2911/)
})
