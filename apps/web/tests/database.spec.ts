import { expect, test } from '@playwright/test'

test('a browser owns its cookie and its persisted synthetic reports', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/')
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
  const journey = await page.evaluate(async () => {
    const ready = await fetch('/api/v1/ready')
    if (ready.status !== 200) throw new Error('PostgreSQL unavailable')
    async function post(path: string, csrf: string, body: object) {
      const response = await fetch(`/api/v1/${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify(body),
      })
      if (response.status !== 201) throw new Error(`${path} returned ${response.status}`)
      return (await response.json()).data
    }
    const session = await post('sessions', 'create', { seed: 42 })
    const report = await post('incidents/generate', session.csrf_token, { scenario: 'fire_multi' })
    const notification = report.notifications[0]
    const pendingAckResponse = await fetch(
      `/api/v1/incidents/${report.id}/notifications/${notification.id}/ack`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrf_token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({ expected_version: report.version }),
      },
    )
    const pendingAck = await pendingAckResponse.json()
    const dispatchResponse = await fetch(`/api/v1/incidents/${report.id}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': session.csrf_token,
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({ expected_version: report.version }),
    })
    const dispatch = await dispatchResponse.json()
    if (dispatchResponse.status !== 200) throw new Error('Dispatch command failed')
    const ackResponse = await fetch(
      `/api/v1/incidents/${report.id}/notifications/${notification.id}/ack`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrf_token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({ expected_version: dispatch.data.version }),
      },
    )
    const acknowledgment = await ackResponse.json()
    if (ackResponse.status !== 200) throw new Error('Acknowledgment command failed')
    const allocateResponse = await fetch(`/api/v1/incidents/${report.id}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': session.csrf_token,
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({ expected_version: acknowledgment.data.incident_version }),
    })
    const allocateDispatch = await allocateResponse.json()
    if (allocateResponse.status !== 200) throw new Error('Allocation dispatch failed')
    const current = await (await fetch('/api/v1/session')).json()
    const stepResponse = await fetch('/api/v1/simulation/step', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': session.csrf_token,
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({ expected_version: current.data.version, seconds: 1 }),
    })
    const step = await stepResponse.json()
    if (stepResponse.status !== 200) throw new Error('Manual clock step failed')
    const analyticsResponse = await fetch('/api/v1/analytics')
    const analytics = await analyticsResponse.json()
    if (analyticsResponse.status !== 200) throw new Error('Analytics fetch failed')
    return {
      incidentId: report.id as string,
      pendingAck: { status: pendingAckResponse.status, body: pendingAck },
      dispatch: dispatch.data,
      acknowledgment: { status: ackResponse.status, body: acknowledgment.data },
      allocateDispatch: allocateDispatch.data,
      step: step.data,
      analytics: analytics.data,
    }
  })
  expect(journey.pendingAck.status).toBe(409)
  expect(journey.pendingAck.body.error.code).toBe('notification_not_delivered')
  expect(journey.dispatch.status).toBe('dispatching')
  expect(journey.dispatch.delivery_attempts).toHaveLength(3)
  expect(
    journey.dispatch.delivery_attempts.every(
      (a: { status: string; attempt_number: number }) =>
        a.status === 'delivered' && a.attempt_number === 1,
    ),
  ).toBe(true)
  expect(
    journey.dispatch.resources.every(
      (item: { newly_allocated_units: number }) => item.newly_allocated_units === 0,
    ),
  ).toBe(true)
  expect(journey.acknowledgment.status).toBe(200)
  expect(journey.acknowledgment.body.ack_trace.outcome).toBe('permitted')
  expect(
    journey.allocateDispatch.resources.some(
      (item: { newly_allocated_units: number }) => item.newly_allocated_units > 0,
    ),
  ).toBe(true)
  expect(journey.step.sim_time_s).toBe(1)
  expect(journey.analytics.incidents.total).toBe(1)
  expect(journey.analytics.delivery_attempts.total).toBe(3)
  expect(journey.analytics.delivery_attempts.succeeded).toBe(3)
  const cookies = await page.context().cookies()
  expect(cookies.find((c) => c.name === 'rescuenet')?.httpOnly).toBe(true)
  await page.reload()
  const detail = await page.evaluate(
    async (incidentId) => (await fetch(`/api/v1/incidents/${incidentId}`)).json(),
    journey.incidentId,
  )
  expect(detail.data).toMatchObject({
    id: journey.incidentId,
    severity: 'critical',
    score: 9,
    status: 'dispatching',
  })
  expect(detail.data.allocations).toHaveLength(1)
  const other = await browser.newPage({ baseURL })
  try {
    await other.goto('/')
    const status = await other.evaluate(async (incidentId) => {
      const start = await fetch('/api/v1/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': 'create',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: '{}',
      })
      if (start.status !== 201) throw new Error('Second session unavailable')
      return (await fetch(`/api/v1/incidents/${incidentId}`)).status
    }, journey.incidentId)
    expect(status).toBe(404)
  } finally {
    await other.close()
  }
})
