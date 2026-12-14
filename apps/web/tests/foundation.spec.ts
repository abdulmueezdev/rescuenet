import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function checkLayout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect(page.getByText(/No real emergency dispatch/)).toBeVisible()
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}

for (const width of [360, 768, 1440]) {
  test(`saved network and command center at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    const failures: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') failures.push(msg.text())
    })
    page.on('pageerror', (error) => failures.push(error.message))
    page.on('requestfailed', (r) => failures.push(r.url()))
    page.on('response', (r) => {
      if (r.status() === 304) {
        expect(r.request().resourceType()).toMatch(/^(script|stylesheet|image|font)$/)
        return
      }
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
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    await page.keyboard.press('Tab')
    const open = page.getByRole('link', { name: 'Open command center' })
    await expect(open).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Command center' })).toBeVisible()
    await expect(page.getByText(/dispatch are planned/)).toBeVisible()
    await checkLayout(page)
    await page.screenshot({ path: info.outputPath(`command-${width}.png`), fullPage: true })
    await page.getByRole('link', { name: 'View network' }).click()
    await page.reload()
    await page.getByText('Devices (36)').click()
    await page.getByText('Links (34)').click()
    await expect(page.locator('details li:visible')).toHaveCount(70)
    await expect(page.getByText(/\(backup\)/)).toHaveCount(2)
    await checkLayout(page)
    for (const name of ['Protocol labs', 'Analytics']) {
      await page.getByRole('link', { name }).click()
      await expect(page.getByRole('heading', { name })).toBeVisible()
      await expect(page.getByText(/are planned/)).toBeVisible()
    }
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
