import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

async function measure(page: Page, state: string) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const root =
      document.querySelector('dialog:modal,.incident-network-presentation,.player-focus') ??
      document
    const all = Array.from(
      root.querySelectorAll<HTMLElement>(
        'button,a[href],select,input,textarea,summary,[role="button"],[role="tab"],[role="switch"],[tabindex="0"]',
      ),
    )
      .filter(
        (el) =>
          el.checkVisibility() &&
          !el.closest('[inert]') &&
          !(el.matches('a[href^="#"]') && el.offsetWidth <= 1),
      )
      .map((el) => ({
        el,
        rect: el.getBoundingClientRect(),
        name: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 36) ?? el.tagName,
      }))
      .filter(({ rect }) => rect.width && rect.height)
    const small: string[] = []
    const close: string[] = []
    let devices = 0
    for (const [i, a] of all.entries()) {
      const r = a.rect
      if (!(a.el instanceof SVGElement) && Math.min(r.width, r.height) < 32)
        small.push(`${a.name} ${r.width}×${r.height}`)
      for (const b of all.slice(i + 1)) {
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue
        const s = b.rect
        const gap = Math.hypot(
          Math.max(0, r.left - s.right, s.left - r.right),
          Math.max(0, r.top - s.bottom, s.top - r.bottom),
        )
        if (Number(gap.toFixed(2)) >= 8) continue
        if (a.el instanceof SVGElement || b.el instanceof SVGElement) devices++
        else close.push(`${a.name} / ${b.name} ${gap.toFixed(2)}`)
      }
    }
    return { small, close, devices, count: all.length, width: innerWidth }
  })
  expect(result.count).toBeGreaterThan(0)
  console.log('spacing', state, JSON.stringify(result))
  expect.soft(result.small, state).toEqual([])
  expect.soft(result.close, state).toEqual([])
}

async function axe(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}

for (const [width, height] of [
  [1366, 768],
  [1440, 900],
  [1920, 1080],
] as const) {
  test(`M02-B spacing and guidance at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const button = (name: string | RegExp) =>
      page.getByRole('button', { name, exact: typeof name === 'string' })
    const primary = page.locator('main .primary:visible')
    await page.goto('/')
    await expect(primary).toHaveText('Report an emergency →')
    await measure(page, 'home')
    const box = await primary.boundingBox()
    if (!box) throw Error('Missing Home action')
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y + box.height).toBeLessThanOrEqual(height)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await primary.click()
    await button('Start demo session').click()
    await button('Submit report').waitFor()
    await measure(page, 'report')
    await button('Cancel').click()
    await button(/Next: Report/).waitFor()
    await measure(page, 'command')
    await button(/Generate Medical small/).click()
    const open = page.getByRole('link', { name: /Next: Open/ })
    await open.waitFor()
    await expect(page.locator('.incident-network-map [data-node]')).toHaveCount(36)
    await measure(page, 'active')
    await button(/Generate Fire multi/).click()
    await expect(open).toHaveText(/fire/i)
    await measure(page, 'two')
    await open.click()
    await button(/Next: Send/).waitFor()
    await measure(page, 'incident')
    await primary.click()
    await button(/Next: Confirm/).waitFor()
    await page.locator('.player').waitFor()
    await measure(page, 'sent')
    if (!(await primary.textContent())?.includes('Hospital')) {
      await button(/Next: Confirm receipt from Fire/).click()
      await button(/Next: Confirm receipt from Hospital/).waitFor()
    }
    await primary.click()
    await expect(page.locator('.player')).toContainText('Reply from Hospital')
    await measure(page, 'reply')
    await button('Presentation mode').click()
    await expect(page.getByText(/Choose Play all communications/)).toBeVisible()
    await measure(page, 'presentation')
    if (width === 1366) await axe(page)
    await expect(button('Play all communications')).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
    await expect(button('Presentation mode')).toBeFocused()
    const incidentUrl = page.url()
    await page.goto('/network')
    await page.getByLabel('Department filter').waitFor()
    await measure(page, 'explorer')
    await page.getByLabel('Department filter').selectOption('Hospital')
    await expect(page.locator('.explorer .insight')).toContainText(/Connects the Hospital/)
    await expect(page.getByText('Model · 2911')).toBeHidden()
    await button('Zoom in').click()
    await button('Pan Left').waitFor()
    await measure(page, 'pan')
    if (width === 1366) await axe(page)
    await button(/Disable link-26/).click()
    await button(/Restore link-26/).waitFor()
    await button(/Disable link-33/).click()
    await button(/Restore link-33/).waitFor()
    await page.goto('/command')
    await button(/Generate Medical small/).click()
    await page.getByRole('link', { name: 'Open generated incident' }).click()
    await button(/Next: Send/).waitFor()
    const brokenIncident = page.url()
    expect(brokenIncident).not.toBe(incidentUrl)
    await primary.click()
    await page.getByRole('link', { name: /Next: Restore/ }).click()
    const repair = page.getByRole('region', { name: 'Repair connections' })
    await expect(repair).toContainText('This cable connects Hospital to the network.')
    expect(new URL(page.url()).searchParams.getAll('focus').sort()).toEqual(['link-26', 'link-33'])
    await expect(page.getByLabel('Source endpoint')).toBeHidden()
    await expect(repair.getByRole('button')).toHaveCount(2)
    await measure(page, 'repair')
    if (width === 1366) await axe(page)
    for (const id of ['26', '33']) {
      const restore = button(new RegExp(`Restore link-${id}`))
      await expect(restore).toBeInViewport({ ratio: 1 })
      await expect(primary).toHaveCount(1)
      await restore.click()
      await expect(restore).toHaveCount(0)
    }
    await expect(primary).toHaveText('Back to incident')
    await primary.click()
    await expect(page).toHaveURL(brokenIncident)
    await button(/Next: Retry/).click()
    await button('Presentation mode').click()
    await expect(page.locator('.incident-network-presentation')).toBeFocused()
    await expect(button(/Next: Confirm/)).toBeEnabled()
    await page.keyboard.press('Escape')
    await expect(button('Presentation mode')).toBeVisible()
    await expect(primary).toContainText('Confirm receipt from Hospital')
    await page.goto('/labs/dhcp')
    await page.locator('.step-intro').waitFor()
    await measure(page, 'lesson')
    for (const phrase of ['asks everyone', 'offers one', 'asks to use', 'reply confirms']) {
      await expect(page.locator('.step-intro')).toContainText(phrase)
      if (phrase !== 'reply confirms') await button('Next').click()
    }
    await page.getByLabel('Scenario').selectOption('PStaff1')
    await expect(page.locator('.player')).toContainText('real Packet Tracer file is separate')
    await expect(page.locator('.player')).not.toContainText('native lab copy')
    if (width === 1366) await axe(page)
    await button('Focus view').click()
    await measure(page, 'lessonfocus')
  })
}
