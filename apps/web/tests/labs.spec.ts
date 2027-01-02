import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const player = (page: Page) => page.getByRole('region', { name: 'Trace playback' })
const captures =
  (globalThis as { process?: { env: Record<string, string> } }).process?.env.CAPTURE_M05 === '1'
async function capture(page: Page, name: string, selector?: string) {
  if (!captures) return
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
  const path = `../../docs/evidence/m05/${name}.png`
  if (selector) await page.locator(selector).screenshot({ path })
  else await page.screenshot({ path, fullPage: true })
}
async function audit(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(axe.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
async function start(page: Page) {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/command')
  await page.getByText('Advanced', { exact: true }).click()
  await page.getByLabel(/Optional scenario seed/).fill('505')
  await button(page, 'Start demo session').click()
  await expect(button(page, /Report emergency/).first()).toBeVisible()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  const origin = new URL(page.url()).origin
  page.on('request', (r) => {
    if (new URL(r.url()).origin !== origin) errors.push(r.url())
  })
  return errors
}
async function last(page: Page) {
  const next = button(page, 'Next')
  for (let i = 0; i < 32 && (await next.isEnabled()); i++) await next.click()
  await expect(next).toBeDisabled()
}
test('M05 explorer inspects, filters and invalidates route playback on failover and reset', async ({
  page,
}) => {
  const errors = await start(page)
  await page.goto('/network')
  await expect(page.locator('.equipment')).toHaveCount(36)
  await expect(page.locator('[data-link]')).toHaveCount(34)
  await capture(page, '01-network', '.explorer')
  await button(page, 'Inspect HRouter').click()
  await page.getByText('Saved interfaces and cables').click()
  await expect(page.getByText('GigabitEthernet0/0.10')).toBeVisible()
  await capture(page, '02-inspector', '.explorer')
  await page.getByLabel('Department filter').selectOption('Hospital')
  await expect(button(page, 'Inspect PRouter')).toHaveCount(0)
  await button(page, 'Zoom in').click()
  await button(page, 'Pan Right').click()
  await button(page, 'Fit diagram').click()
  await button(page, 'Reset view').click()
  await page.setViewportSize({ width: 360, height: 800 })
  await audit(page)
  await capture(page, '03-mobile-network', '.explorer')
  await page.getByLabel('Department filter').selectOption('Hospital')
  await capture(page, '03-mobile-detail', '.explorer')
  await button(page, 'Reset view').click()
  await page.setViewportSize({ width: 1440, height: 960 })
  await button(page, 'Trace modeled route').click()
  await expect(player(page)).toContainText('Current trace')
  await expect(page.getByRole('region', { name: 'Modeled trace result' })).toContainText('Cost 1 ')
  await button(page, 'Next').click()
  await capture(page, '04-primary', '.player')
  await button(page, 'Play').click()
  await button(page, /Disable link-26/).click()
  await expect(player(page)).toContainText('Historical trace')
  await expect(button(page, 'Play')).toBeDisabled()
  await button(page, 'Recalculate').click()
  await expect(player(page)).toContainText('Current trace')
  await expect(page.getByRole('region', { name: 'Modeled trace result' })).toContainText('Cost 101')
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  await capture(page, '05-backup', '.player')
  await button(page, /Disable link-33/).click()
  await button(page, 'Recalculate').click()
  await expect(player(page)).toContainText('unreachable')
  await expect(player(page).locator('[data-marker="packet"]')).toHaveCount(0)
  await capture(page, '06-unreachable', '.player')
  await page.getByLabel('Source endpoint').selectOption('HStaff1')
  await button(page, 'Trace modeled route').click()
  await expect(player(page)).toContainText('HStaff1')
  await expect(page.locator('.trace-box .link-chip').filter({ hasText: 'link-19' })).toHaveCount(2)
  await button(page, 'Reset session').click()
  await button(page, 'Confirm reset').click()
  await expect(player(page)).toHaveCount(0)
  expect(errors).toEqual([])
})
test('M05 six lessons support keyboard, replay, reduced motion and read-only navigation', async ({
  page,
}) => {
  test.setTimeout(180000)
  const errors = await start(page)
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' && !r.url().endsWith('/trace')) writes.push(r.url())
  })
  await page.goto('/labs')
  await capture(page, '07-index')
  const cases = [
    ['vlan', 'Tag the trunk'],
    ['dhcp', 'Offer'],
    ['dns-http', 'DNS answer'],
    ['ftp-email', 'Active FTP data'],
    ['ospf', 'Examine'],
    ['nat-acl', 'Overload the outside interface'],
  ]
  for (const [i, [slug, expected]] of cases.entries()) {
    await page.locator(`a[href="/labs/${slug}"]`).click()
    const panel = player(page)
    await expect(panel).toContainText('Step 1 of')
    await expect(button(page, 'Previous')).toBeDisabled()
    await panel.focus()
    await page.keyboard.press('ArrowRight')
    await expect(panel).toContainText(expected)
    await capture(page, `${i + 10}-${slug}`)
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.keyboard.press('ArrowLeft')
    await expect(panel).toContainText('Step 1 of')
    await panel.scrollIntoViewIfNeeded()
    await page.keyboard.press('Space')
    await expect(button(page, 'Pause')).toBeVisible()
    await page.keyboard.press('Space')
    await expect(button(page, 'Play')).toBeVisible()
    await page.keyboard.press('r')
    await button(page, 'Pause').click()
    await expect(
      panel
        .locator('[data-marker]')
        .evaluateAll((nodes) => nodes.flatMap((n) => n.getAnimations()).length),
    ).resolves.toBe(0)
    await audit(page)
    if (slug === 'ospf') {
      await last(page)
      await expect(panel).toContainText('cost 1')
      await capture(page, '17-final-route', '.player')
    }
    if (slug === 'ftp-email') {
      await page.getByLabel('Scenario').selectOption('staff')
      await expect(panel).toContainText('blocked by acl')
      await expect(panel.locator('[data-marker="packet"]')).toHaveCount(0)
    }
    if (slug === 'dhcp') {
      await page.getByLabel('Scenario').selectOption('HOp2')
      await expect(panel).toContainText('No Discover')
    }
    await page.getByRole('link', { name: /All labs/ }).click()
  }
  expect(writes).toEqual([])
  expect(errors).toEqual([])
})
test('M05 phone and tablet lesson controls, Dijkstra failures and restoration', async ({
  page,
}) => {
  const errors = await start(page)
  await page.goto('/labs/ospf')
  await expect(player(page)).toContainText('Current trace')
  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: 900 })
    await button(page, 'Next').click()
    await capture(page, `18-motion-reduced-${width}`)
    await audit(page)
  }
  for (const [action, result] of [
    ['Disable link-26', 'cost 101'],
    ['Disable link-33', 'unreachable'],
    ['Restore link-26', 'cost 1'],
    ['Restore link-33', 'cost 1'],
    ['Disable link-30', 'unreachable'],
    ['Restore link-30', 'cost 1'],
  ]) {
    await button(page, new RegExp(action)).click()
    await button(page, 'Recalculate').click()
    await expect(player(page)).toContainText('Current trace')
    await last(page)
    if (action === 'Disable link-26') await capture(page, '16-dijkstra-backup', '.player')
    await expect(player(page)).toContainText(result)
  }
  await page.getByLabel('Scenario').selectOption('fire')
  await expect(player(page)).toContainText('fire · Revision')
  await button(page, /Disable link-28/).click()
  await button(page, 'Recalculate').click()
  await expect(player(page)).toContainText('Current trace')
  await last(page)
  await expect(player(page)).toContainText('link-34')
  expect(errors).toEqual([])
})

test('M05 animation advances, pauses, cleans up and does not mutate simulation time', async ({
  browser,
  baseURL,
}, info) => {
  const context = await browser.newContext({
    baseURL,
    reducedMotion: 'no-preference',
    viewport: { width: 1440, height: 960 },
    recordVideo: captures
      ? { dir: info.outputPath('recording'), size: { width: 1080, height: 720 } }
      : undefined,
  })
  const page = await context.newPage()
  const errors = await start(page)
  await page.goto('/labs/dns-http')
  const panel = player(page)
  await button(page, 'Focus view').click()
  await panel.focus()
  await page.keyboard.press('Space')
  await expect(button(page, 'Pause')).toBeVisible()
  const stats = await panel.evaluate(async (root) => {
    const marker = root.querySelector('[data-marker]') as SVGGElement
    const samples: number[] = [],
      positions = new Set<string>()
    const start = performance.now()
    while (performance.now() - start < 1200) {
      samples.push(await new Promise<number>((r) => requestAnimationFrame(r)))
      positions.add(getComputedStyle(marker).transform)
    }
    const elapsed = samples[samples.length - 1] - samples[0]
    const gaps = samples
      .slice(1)
      .map((t, i) => t - samples[i])
      .sort((a, b) => a - b)
    return {
      elapsed,
      frames: samples.length,
      positions: positions.size,
      p95ms: gaps[Math.floor(gaps.length * 0.95)],
    }
  })
  console.log('Measured RAF', JSON.stringify(stats))
  expect(stats.positions).toBeGreaterThan(1)
  await button(page, 'Pause').click()
  const step = await panel.locator('progress').getAttribute('value')
  await page.waitForTimeout(2500)
  expect(await panel.locator('progress').getAttribute('value')).toBe(step)
  await button(page, 'Play').click()
  await expect.poll(() => panel.locator('progress').getAttribute('value')).not.toBe(step)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Focus view')).toBeVisible()
  await button(page, 'Replay').click()
  await page.getByRole('link', { name: /All labs/ }).click()
  await expect(panel).toHaveCount(0)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  const session = await page.evaluate(
    async () => (await (await fetch('/api/v1/session')).json()).data,
  )
  expect([session.sim_time_s, session.version]).toEqual([0, 0])
  expect(errors).toEqual([])
  const video = page.video()
  await context.close()
  if (captures && video) await video.saveAs('../../docs/evidence/m05/19-playback.webm')
})

test('M05 recovers from lost lab response and clears the old session after expiry', async ({
  page,
}) => {
  await start(page)
  await page.route('**/labs/dhcp/trace', (route) => route.abort(), { times: 1 })
  await page.goto('/labs/dhcp')
  await button(page, 'Retry lesson').click()
  await expect(player(page)).toContainText('Discover')
  await button(page, 'Next').click()
  await page.context().clearCookies()
  await page.getByLabel('Scenario').selectOption('HOp1')
  await expect(player(page)).toHaveCount(0)
  await button(page, 'Start new demo session').click()
  await expect(player(page)).toContainText('Step 1 of 4')
})

test('M05 moving primary and backup paths keep the overlay read by the trace', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const errors = await start(page)
  await page.goto('/network')
  const panel = player(page)
  async function travel(link: string) {
    await button(page, 'Focus view').click()
    await expect(panel.locator(`[data-link="${link}"] path`)).toHaveCount(1)
    await button(page, 'Play').click()
    const marker = panel.locator('[data-marker="packet"]')
    await expect
      .poll(() =>
        marker.evaluate((node) =>
          node.getAnimations().some((a) => a.playState === 'running' && Number(a.currentTime) > 0),
        ),
      )
      .toBe(true)
    await button(page, 'Pause').click()
    await page.keyboard.press('Escape')
  }
  await button(page, 'Trace modeled route').click()
  await button(page, 'Next').click()
  await travel('link-26')

  // Hold the real request until another tab changes the overlay.
  const other = await page.context().newPage()
  await other.goto('/network')
  await page.route(
    '**/network/trace',
    async (route) => {
      await button(other, /Disable link-26/).click()
      await expect(other.getByRole('heading', { name: 'Topology · Rev 1' })).toBeVisible()
      await route.continue()
    },
    { times: 1 },
  )
  await button(page, 'Trace modeled route').click()
  await expect(panel).toContainText('Revision 1')
  await expect(panel).toContainText('Current trace')
  await expect(panel.locator('[data-link="link-26"] text')).toContainText('×')
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  await travel('link-33')
  await other.close()
  expect(errors).toEqual([])
})

test('M06-UX overview fits both axes and supports keyboard focus and device inspection', async ({
  page,
}) => {
  const errors = await start(page)
  await page.goto('/network')
  const map = page.locator('.explorer .diagram-scroll')
  await expect(map.locator('.equipment')).toHaveCount(36)
  await expect(map.locator('[data-link]')).toHaveCount(34)
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1366, 768],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
    [768, 1024],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(
        () =>
          map.evaluate((el) => {
            const rect = el.getBoundingClientRect()
            return [
              document.documentElement.scrollWidth <= innerWidth,
              el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
              rect.top >= 0 && rect.bottom <= innerHeight + 1,
              [...el.querySelectorAll('.equipment,[data-link]')].every((node) => {
                const r = node.getBoundingClientRect()
                return (
                  r.top >= rect.top - 1 &&
                  r.bottom <= rect.bottom + 1 &&
                  r.left >= rect.left - 1 &&
                  r.right <= rect.right + 1
                )
              }),
            ]
          }),
        { message: `Map fit at ${width} × ${height}` },
      )
      .toEqual([true, true, true, true])
  }
  await page.addStyleTag({ content: 'html {font-size:125%}' })
  await audit(page)
  await button(page, 'Focus map').focus()
  await page.keyboard.press('Enter')
  await button(page, 'Hide inspector').click()
  await button(page, 'Inspect HRouter').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Inspect a device')).toHaveValue('HRouter')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Focus map')).toBeFocused()
  expect(errors).toEqual([])
})

test('M06-UX moving packet and cable progress pause, resize and replay without writes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const errors = await start(page)
  await page.goto('/network')
  await button(page, 'Trace modeled route').click()
  const panel = player(page)
  const marker = panel.locator('[data-marker="packet"]')
  const cable = panel.locator('[data-progress]').first()
  const position = () => marker.evaluate((node) => getComputedStyle(node).transform)
  const offset = () => cable.evaluate((node) => parseFloat(getComputedStyle(node).strokeDashoffset))
  await expect(button(page, 'Play')).toBeInViewport()
  await panel.getByLabel('Speed').selectOption('0.5')
  await button(page, 'Play').click()
  await expect.poll(offset).toBeLessThan(0.94)
  const from = await position()
  await expect.poll(position).not.toBe(from)
  await button(page, 'Pause').click()
  const stopped = await position()
  const fraction = await offset()
  expect(fraction).toBeGreaterThan(0)
  await page.waitForTimeout(220)
  expect(await position()).toEqual(stopped)
  await page.setViewportSize({ width: 768, height: 1024 })
  await panel.getByLabel('Speed').selectOption('2')
  await expect.poll(offset).toBeCloseTo(fraction, 2)
  await button(page, 'Play').click()
  await expect.poll(offset).toBeLessThan(fraction)
  await button(page, 'Show entire network').click()
  await expect(panel.locator('[data-link]')).toHaveCount(34)
  await button(page, 'Replay').click()
  await expect.poll(() => marker.evaluate((node) => node.getAnimations()[0]?.playbackRate)).toBe(2)
  // Headless Chromium keeps background tabs visible, so inject only the visibility signal.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(button(page, 'Play')).toBeVisible()
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await button(page, 'Play').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(panel).toContainText('Reduced motion')
  await expect.poll(() => marker.evaluate((node) => node.getAnimations().length)).toBe(0)
  await button(page, 'Next').click()
  await expect(panel).toContainText('Step 2')
  await page.getByLabel('Destination endpoint').selectOption('PRouter')
  await expect(button(page, 'Play')).toBeDisabled()
  expect(
    await page.evaluate(async () => (await (await fetch('/api/v1/session')).json()).data.version),
  ).toBe(0)
  expect(errors).toEqual([])
})
