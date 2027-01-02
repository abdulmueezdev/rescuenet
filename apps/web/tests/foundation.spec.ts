import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function checkLayout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect(page.getByText(/no real messages or native Packet Tracer traffic/i)).toBeVisible()
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}

for (const width of [360, 768, 1440]) {
  test(`saved network and command center at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    const failures: string[] = []
    let allowSession503 = false
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return
      if (allowSession503 && msg.text().includes('status of 503')) return
      failures.push(msg.text())
    })
    page.on('pageerror', (error) => failures.push(error.message))
    page.on('requestfailed', (r) => failures.push(r.url()))
    page.on('response', (r) => {
      if (r.status() === 304) {
        expect(r.request().resourceType()).toMatch(/^(script|stylesheet|image|font)$/)
        return
      }
      if (allowSession503 && r.status() === 503 && r.url().endsWith('/api/v1/session')) return
      if (!r.ok() || !r.url().startsWith('http://127.0.0.1:4173/'))
        failures.push(`${r.status()} ${r.url()}`)
    })
    const health = page.waitForResponse('**/api/v1/health')
    const topology = page.waitForResponse('**/api/v1/topology')
    await page.goto('/')
    expect((await (await health).json()).data.status).toBe('ok')
    const body = await (await topology).json()
    expect(body.meta.source).toBe('saved_packet_tracer_snapshot')
    expect(body.data.source.runtime_verified).toBe(false)
    await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
    await expect(page.getByText('36 devices · 34 links')).toBeVisible()
    await expect(page.getByText('HRouter · VLANs 10 & 11')).toBeVisible()
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
      true,
    )
    await checkLayout(page)
    await page.screenshot({ path: info.outputPath(`home-${width}.png`), fullPage: true })
    expect(failures).toEqual([])

    allowSession503 = true
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    await page.keyboard.press('Tab')
    const open = page.getByRole('link', { name: 'Report an emergency →' })
    await expect(open).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Command center' })).toBeVisible()
    await expect(page.getByText('Simulation database unavailable')).toBeVisible()
    await checkLayout(page)
    await page.screenshot({ path: info.outputPath(`command-${width}.png`), fullPage: true })

    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Network' })
      .click()
    await expect(page.getByRole('heading', { name: 'Network', exact: true })).toBeVisible()
    await page.reload()
    await page.getByText('Devices (36)').click()
    await page.getByText('Links (34)').click()
    await expect(page.locator('details li:visible')).toHaveCount(70)
    await expect(page.getByText(/\(backup\)/)).toHaveCount(2)
    await checkLayout(page)

    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Protocol labs' })
      .click()
    await expect(page.getByRole('heading', { name: 'Protocol labs', exact: true })).toBeVisible()
    await expect(page.locator('.lab-index a')).toHaveCount(6)
    await checkLayout(page)

    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Analytics' })
      .click()
    await expect(page.getByRole('heading', { name: 'Analytics', exact: true })).toBeVisible()
    await expect(page.getByText('Simulation database unavailable')).toBeVisible()
    await checkLayout(page)

    expect(failures).toEqual([])
  })
}

test('API errors stay JSON through the SPA proxy', async ({ request }) => {
  for (const [path, status, code] of [
    ['missing', 404, 'http_404'],
    ['ready', 503, 'database_not_configured'],
  ] as const) {
    const r = await request.get(`/api/v1/${path}`)
    expect(r.status()).toBe(status)
    expect((await r.json()).error.code).toBe(code)
  }
})

test('injected health interruption shows loading and retry recovers against Flask', async ({
  page,
}) => {
  let interrupt = () => {}
  const pending = new Promise<void>((resolve) => {
    interrupt = resolve
  })
  await page.route(
    '**/api/v1/health',
    async (route) => {
      await pending
      await route.abort()
    },
    { times: 1 },
  )
  await page.goto('/')
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('Checking API…')
  interrupt()
  await expect(page.getByRole('status', { name: 'API health' })).toContainText('API unavailable')
  const recovered = page.waitForResponse('**/api/v1/health')
  await page.getByRole('button', { name: 'Retry' }).click()
  expect((await recovered).status()).toBe(200)
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
})
