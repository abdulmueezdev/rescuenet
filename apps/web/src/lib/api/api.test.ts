import { afterEach, expect, it, vi } from 'vitest'
import { formatRate, formatSimTime, formatUtc, utcDateRange } from '../format'
import { ApiError, IdempotencyLedger, health, routedEndpoints, topology, vlans } from './index'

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
    schema_version: 1 as const,
    nodes: [
      {
        id: 'router',
        name: 'router',
        type: 'Router' as const,
        model: '2911',
        saved_power: true,
        position: { x: 0, y: 0 },
        saved_interfaces: [{}, { dot1q: '11' }],
      },
    ],
    links: [],
    dns_records: [],
    notes: [],
    source: {
      kind: 'saved_snapshot' as const,
      filename: 'cnproject.pkt' as const,
      sha256: '0'.repeat(64),
      runtime_verified: false as const,
      packet_tracer_version: 'test',
    },
  }
  expect(vlans(input, 'router')).toEqual([{ dot1q: '11' }])
  expect(vlans(input, 'missing')).toEqual([])
})

it('parses structured HTTP errors into typed ApiError and flags uncertain failures', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json(
      {
        error: { code: 'stale_version', message: 'Refresh the incident.', fields: {} },
        request_id: '11111111-1111-1111-1111-111111111111',
      },
      { status: 409 },
    ),
  )
  await expect(topology(request)).rejects.toMatchObject({
    name: 'ApiError',
    status: 409,
    code: 'stale_version',
    requestId: '11111111-1111-1111-1111-111111111111',
  })

  expect(new ApiError({ message: 'timeout', kind: 'timeout' }).isUncertain()).toBe(true)
  expect(new ApiError({ message: 'stale', status: 409, code: 'stale_version' }).isUncertain()).toBe(
    false,
  )
})

it('retains Idempotency-Key across uncertain retries with matching payload and rotates after settle', () => {
  const ledger = new IdempotencyLedger()
  const first = ledger.acquire('inc:1:dispatch', { expected_version: 1 })
  const retry = ledger.acquire('inc:1:dispatch', { expected_version: 1 })
  expect(first.reused).toBe(false)
  expect(retry.reused).toBe(true)
  expect(retry.key).toBe(first.key)

  const changedPayload = ledger.acquire('inc:1:dispatch', { expected_version: 2 })
  expect(changedPayload.reused).toBe(false)
  expect(changedPayload.key).not.toBe(first.key)

  ledger.settle('inc:1:dispatch')
  const fresh = ledger.acquire('inc:1:dispatch', { expected_version: 2 })
  expect(fresh.reused).toBe(false)
  expect(fresh.key).not.toBe(changedPayload.key)
})

it('formats UTC filter boundaries and unavailable metrics safely', () => {
  expect(utcDateRange('2026-12-15', '2026-12-15')).toEqual({
    from: '2026-12-15T00:00:00Z',
    to: '2026-12-16T00:00:00Z',
  })
  expect(utcDateRange('2026-12-16', '2026-12-15')).toEqual({
    error: 'From date must be on or before To date.',
  })
  expect(formatRate(null)).toBe('Unavailable')
  expect(formatSimTime(null)).toBe('Unavailable')
  expect(formatUtc(null)).toBe('Unavailable')
  expect(formatRate(0.75)).toBe('75%')
})

it('excludes Layer 2 switches and power devices from routedEndpoints', () => {
  const snapshot = {
    schema_version: 1 as const,
    source: {
      kind: 'saved_snapshot' as const,
      filename: 'cnproject.pkt' as const,
      sha256: '0'.repeat(64),
      packet_tracer_version: 'test',
      runtime_verified: false as const,
    },
    nodes: [
      {
        id: 'HTTP',
        name: 'HTTP',
        type: 'Server' as const,
        model: 'Server',
        saved_power: true,
        position: { x: 0, y: 0 },
      },
      {
        id: 'HRouter',
        name: 'HRouter',
        type: 'Router' as const,
        model: '2911',
        saved_power: true,
        position: { x: 0, y: 0 },
      },
      {
        id: 'HSwitch',
        name: 'HSwitch',
        type: 'Switch' as const,
        model: '2960',
        saved_power: true,
        position: { x: 0, y: 0 },
      },
      {
        id: 'Pwr',
        name: 'Pwr',
        type: 'Power Distribution Device' as const,
        model: 'UPS',
        saved_power: true,
        position: { x: 0, y: 0 },
      },
    ],
    links: [],
    dns_records: [],
    notes: [],
  }
  expect(routedEndpoints(snapshot).map((n) => n.id)).toEqual(['HTTP', 'HRouter'])
})

it('treats unreadable success, abort and gateway timeout as uncertain', () => {
  for (const kind of ['envelope', 'abort'] as const) {
    expect(new ApiError({ kind, message: 'missing' }).isUncertain()).toBe(true)
  }
  expect(new ApiError({ status: 504, message: 'timeout' }).isUncertain()).toBe(true)
})
