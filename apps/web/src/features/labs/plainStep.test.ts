import { expect, it } from 'vitest'
import { plainStep } from './plainStep'

it.each([
  ['vlan-01', 'Enter the access port', 'forward', 'group'],
  ['dhcp-04', 'ACK', 'permitted', 'address'],
  ['dns-http-05', 'ACK', 'permitted', 'ready to talk'],
  ['ftp-email-01', 'FTP control', 'permitted', 'files'],
  ['ospf-01', 'Examine CentralRouter → HRouter', 'relax', 'better path'],
  ['nat-acl-01', 'Reverse the translation', 'reverse', 'reply'],
  ['dhcp-01', 'No Discover', 'disabled', 'requests are off'],
  ['dns-http-01', 'DNS query', 'unreachable', 'no connected path'],
  ['ftp-email-01', 'FTP control', 'blocked_by_acl', 'stops this message'],
  ['ftp-email-01', 'Passive FTP data', 'unsupported', 'cannot show'],
])('opens %s %s with a plain account of the result', (id, title, decision, meaning) => {
  expect(plainStep({ id, title, decision })).toContain(meaning)
})
