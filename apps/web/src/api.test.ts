import { afterEach, expect, it, vi } from 'vitest'
import { health, topology, vlans } from './api'

const request = { signal: new AbortController().signal }
afterEach(() => {
  vi.unstubAllGlobals()
})

it.each([
  new Response('down', { status: 503 }),
  Response.json({ data: { status: 'ok' } }),
  new Response('<html>'),
])('rejects an unconfirmed health response', async (response) => {
  vi.stubGlobal('fetch', async () => response)
  await expect(health(request)).rejects.toThrow()
})

it('rejects a simulation in place of a saved snapshot', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ meta: { source: 'educational_simulation' } }))
  await expect(topology(request)).rejects.toThrow()
})

it('reads only tagged interfaces from the selected router', () => {
  const input = {
    nodes: [{ id: 'router', type: 'Router', saved_interfaces: [{}, { dot1q: '11' }] }],
    links: [],
    source: { runtime_verified: false as const, packet_tracer_version: 'test' },
  }
  expect(vlans(input, 'router')).toEqual([{ dot1q: '11' }])
  expect(vlans(input, 'missing')).toEqual([])
})
