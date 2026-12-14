import { expect, test } from '@playwright/test'

test('a browser owns its cookie and its persisted synthetic reports', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/')
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
  const id = await page.evaluate(async () => {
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
    return report.id as string
  })
  const cookies = await page.context().cookies()
  expect(cookies.find((c) => c.name === 'rescuenet')?.httpOnly).toBe(true)
  await page.reload()
  const detail = await page.evaluate(
    async (incidentId) => (await fetch(`/api/v1/incidents/${incidentId}`)).json(),
    id,
  )
  expect(detail.data).toMatchObject({
    id,
    severity: 'critical',
    score: 9,
    status: 'classified',
    allocations: [],
  })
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
    }, id)
    expect(status).toBe(404)
  } finally {
    await other.close()
  }
})
