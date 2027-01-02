import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

function shouldCapture() {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  return proc?.env?.CAPTURE_V2_M01 === '1'
}

async function capture(page: Page, filename: string, scrollTop = true) {
  if (!shouldCapture()) return
  await page.mouse.move(0, 0)
  await page.evaluate((top) => {
    if (top) window.scrollTo(0, 0)
    if (document.activeElement instanceof HTMLElement && !document.querySelector('dialog[open]')) {
      document.activeElement.blur()
    }
  }, scrollTop)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `../../docs/evidence/v2-m01/${filename}` })
}

async function assertAxeAndFit(page: Page) {
  const overflow = await page.evaluate(() => {
    const sw = document.documentElement.scrollWidth
    const iw = innerWidth
    if (sw <= iw) return []
    return [...document.querySelectorAll('body *')]
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          tag: el.tagName,
          cls: el.className?.toString?.() ?? '',
          right: Math.round(r.right),
          iw,
        }
      })
      .filter((item) => item.right > item.iw + 1)
      .slice(0, 10)
  })
  expect(overflow).toEqual([])
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}

async function assertParagraphWordCap(page: Page, maxWords = 40) {
  const offenders = await page.evaluate((limit) => {
    const paragraphs = [...document.querySelectorAll('main p')]
    return paragraphs
      .filter((el) => {
        if (el.closest('details:not([open])')) return false
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0
      })
      .map((el) => {
        const text = (el.textContent ?? '').trim()
        const words = text ? text.split(/\s+/).length : 0
        return { text, words }
      })
      .filter((entry) => entry.words > limit)
  }, maxWords)
  expect(offenders).toEqual([])
}

async function startSession(page: Page, seed = '801') {
  await page.goto('/command')
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
  await page.getByText('Advanced', { exact: true }).click()
  await page.getByLabel(/Optional scenario seed/).fill(seed)
  await page.getByRole('button', { name: 'Start demo session' }).click()
  await expect(page.getByRole('button', { name: /Report emergency/ }).first()).toBeVisible()
}

test('V2-M01 PR-A: Next-action card above fold, progressive disclosure, glossary chips, and lifecycle states', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await startSession(page, '801')

  // Primary CTA visible without scrolling on empty Command Center
  const primaryBtn = page.locator('.next-action-primary .primary').first()
  await expect(primaryBtn).toHaveText('Next: Report emergency →')
  expect(await primaryBtn.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(
    768,
  )
  await assertParagraphWordCap(page, 40)
  await expect(page.getByText('Topology rev:')).toBeHidden()
  await expect(page.locator('.incident-network-view')).toHaveCount(0)
  await expect(page.locator('.idle-network')).toBeVisible()

  // Queue sits above the topology map (fixes OF-03)
  const order = await page.evaluate(() => {
    const queue = document.querySelector('.command-queue')
    const map = document.querySelector('.idle-network')
    if (!queue || !map) throw new Error('Missing queue or map')
    return { queueTop: queue.getBoundingClientRect().top, mapTop: map.getBoundingClientRect().top }
  })
  expect(order.queueTop).toBeLessThan(order.mapTop)

  // Reduced motion enforces zero active animations
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)

  // Glossary chips work on hover AND keyboard focus
  for (const term of ['ICMP proxy', 'OSPF', 'DORA', 'NAT/PAT']) {
    const chip = page.getByRole('button', { name: term })
    await chip.hover()
    await expect(chip).toHaveAttribute('aria-expanded', 'true')
    await page.mouse.move(0, 0)
    await chip.focus()
    await expect(chip).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(chip).toHaveAttribute('aria-expanded', 'false')
  }

  await assertAxeAndFit(page)
  await capture(page, '01-command-empty-after.png')

  // Populated Command Center: VLAN/router/cost facts collapsed by default
  await page.getByRole('button', { name: /Generate Disaster critical/ }).click()
  await expect(page.getByText('Scenario created: Disaster critical')).toBeVisible()
  await expect(page.locator('.command-departments').getByText('VLAN 11')).toBeHidden()
  await assertAxeAndFit(page)
  await capture(page, '02-command-active-after.png')

  // Open incident detail and walk every stage checking visible primary CTA + What changed
  await page.getByRole('link', { name: 'Open generated incident' }).click()
  await expect(page.locator('.incident-controls')).toContainText('CLASSIFIED')
  await expect(primaryBtn).toHaveText('Next: Send emergency notifications →')
  expect(await primaryBtn.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(
    768,
  )
  await assertParagraphWordCap(page, 40)
  await assertAxeAndFit(page)
  await capture(page, '03-incident-classified-after.png')

  await primaryBtn.click()
  await expect(page.locator('.state-success').getByText('What changed')).toBeVisible()
  await expect(page.locator('.incident-controls')).toContainText('DISPATCHING · AWAITING REPLY')
  await expect(primaryBtn).toContainText('Next: Confirm receipt from')
  expect(await primaryBtn.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(
    768,
  )
  await assertAxeAndFit(page)
  await capture(page, '04-incident-dispatched-after.png')

  for (let i = 0; i < 4; i++) {
    await primaryBtn.click()
    await expect(page.locator('.state-success').getByText('What changed')).toBeVisible()
  }
  await expect(primaryBtn).toHaveText('Next: Allocate required resources →')
  await primaryBtn.click()
  await expect(primaryBtn).toHaveText('Next: Mark units responding →')
  await primaryBtn.click()
  await expect(page.locator('.incident-controls')).toContainText('RESPONDING')
  await expect(primaryBtn).toHaveText('Next: Resolve emergency →')
  await primaryBtn.click()
  await expect(page.locator('.incident-controls')).toContainText('RESOLVED')
  await expect(primaryBtn).toHaveText('Next: Review session analytics →')

  // 360px mobile check with zero overflow
  await page.setViewportSize({ width: 360, height: 800 })
  await assertAxeAndFit(page)
})

test('V2-M01 PR-A: Cancel-vs-Resolve confirmation dialog explains unit release before acting', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await startSession(page, '802')

  await page.getByRole('button', { name: 'Next: Report emergency →' }).click()
  const report = page.getByRole('dialog', { name: 'Report emergency' })
  await report.getByLabel('Affected count (0 to 100)').fill('1')
  await report.getByRole('button', { name: 'Submit report' }).click()
  const primaryBtn = page.locator('.next-action-primary .primary').first()
  await primaryBtn.click()
  await primaryBtn.click()
  await primaryBtn.click()
  await expect(primaryBtn).toHaveText('Next: Mark units responding →')

  // Keyboard open Cancel dialog, verify pre-action explanation, cancel via Escape
  const cancelBtn = page.getByRole('button', { name: 'Cancel incident' })
  await cancelBtn.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('alertdialog', { name: 'Cancel incident' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('releases all 1 reserved unit(s) once')
  await expect(dialog).toContainText('Resolve')
  await capture(page, '05-incident-cancel-after.png', false)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(cancelBtn).toBeFocused()
  await expect(page.locator('.incident-controls')).toContainText('READY TO RESPOND')

  // Reopen and confirm cancellation -> releases 1 unit once
  await cancelBtn.click()
  await dialog.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.incident-controls')).toContainText('CANCELLED')
  await expect(page.locator('.incident-controls')).toContainText(
    'Released · Hospital · 1 Ambulance',
  )
  await expect(page.locator('.next-action-card')).toBeFocused()
  await expect(page.locator('main .primary:visible')).toHaveCount(1)
  await expect(page.locator('.incident-network-map')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.incident-controls')).toContainText('CANCELLED')
  await page.getByRole('link', { name: 'Back to command center' }).click()
  await expect(page.getByText('4 / 4 available')).toHaveCount(2)
})

test('V2-M01 PR-A: failure-guidance regression prioritizes route restoration and retry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await startSession(page, '803')

  await page.goto('/network')
  await page.getByRole('button', { name: 'Disable link-26 Hospital uplink' }).click()
  await expect(page.getByText('link-26 disabled at topology revision 1.')).toBeVisible()
  await page.getByRole('button', { name: 'Disable link-33 Hospital to Police backup' }).click()
  await expect(page.getByText('link-33 disabled at topology revision 2.')).toBeVisible()

  await page.goto('/command')
  await page.getByRole('button', { name: /Generate Medical small/ }).click()
  await page.getByRole('link', { name: 'Open generated incident' }).click()
  const incidentUrl = page.url()
  const primaryBtn = page.locator('.next-action-primary .primary').first()
  await primaryBtn.click()

  await expect(page.locator('.incident-controls')).toContainText('ACTION NEEDED · ROUTE DOWN')
  await expect(page.locator('.incident-controls')).toContainText(
    'Restore the route to Hospital in Network, then retry delivery.',
  )
  await expect(primaryBtn).toHaveText('Next: Restore link in Network →')
  await expect(page.getByRole('button', { name: /Confirm receipt/ })).toHaveCount(0)
  await assertAxeAndFit(page)
  await capture(page, '06-incident-failure-after.png')

  await primaryBtn.click()
  await page.getByRole('button', { name: 'Restore link-26 Hospital uplink' }).click()
  await page.getByRole('button', { name: 'Restore link-33 Hospital to Police backup' }).click()
  await page.getByRole('link', { name: 'Back to incident' }).click()
  await expect(page).toHaveURL(incidentUrl)
  await expect(page.locator('.incident-controls')).toContainText('ACTION NEEDED · RETRY')
  await expect(primaryBtn).toHaveText('Next: Retry delivery to Hospital →')
  await primaryBtn.click()
  await expect(primaryBtn).toHaveText('Next: Confirm receipt from Hospital →')
})

test('V2-M01 PR-B: Fresh-user 3-click journey, dismissible walkthrough isolation, 360px, and captures', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const writes: string[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET' && req.url().includes('/api/v1/')) writes.push(req.url())
  })
  try {
    await page.goto('/')
    await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
    await expect(page.locator('.guided-path-card')).toHaveCount(3)
    const banner = page.getByRole('region', { name: 'First-run walkthrough' })
    await expect(banner).toContainText('Step 1 of 3')
    await assertParagraphWordCap(page, 40)
    await assertAxeAndFit(page)
    await capture(page, '07-home-after.png')

    await banner.scrollIntoViewIfNeeded()
    await capture(page, '08-walkthrough-after.png', false)

    // Walkthrough stepping + skip + reload persistence + Replay + Escape triggers ZERO API writes
    await banner.getByRole('button', { name: 'Next step' }).click()
    await expect(banner).toContainText('Step 2 of 3')
    await banner.getByRole('button', { name: 'Skip tour' }).click()
    await expect(banner).toBeHidden()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Replay quick tour' })).toBeVisible()
    await page.getByRole('button', { name: 'Replay quick tour' }).click()
    await expect(banner).toContainText('Step 1 of 3')
    await banner.getByRole('button', { name: 'Next step' }).focus()
    await page.keyboard.press('Escape')
    await expect(banner).toBeHidden()
    expect(writes).toEqual([])
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)

    // 360px mobile overflow + axe check on Home
    await page.setViewportSize({ width: 360, height: 800 })
    await assertAxeAndFit(page)
    await capture(page, '09-mobile-360-after.png')
    await page.setViewportSize({ width: 1366, height: 768 })

    // Fresh-profile <= 3 clicks: home -> session -> reported incident
    let clicks = 0
    await page.getByRole('link', { name: 'Report an emergency →' }).click()
    clicks += 1
    await page.getByRole('button', { name: 'Start demo session' }).click()
    clicks += 1
    const dialog = page.getByRole('dialog', { name: 'Report emergency' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Submit report' }).click()
    clicks += 1
    expect(clicks).toBeLessThanOrEqual(3)
    await expect(page).toHaveURL(/\/incidents\/[0-9a-f-]+$/)
    await expect(page.locator('.next-action-primary .primary')).toHaveText(
      'Next: Send emergency notifications →',
    )
    await assertAxeAndFit(page)
  } finally {
    await context.close()
  }
})

test('V2-M01 PR-B: Keyboard-only journey from Home through resolved incident', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  try {
    await page.goto('/')
    await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')

    // Helper: Tab until a locator matches focus (bounded so tests never hang)
    async function tabTo(selector: string, maxTabs = 40) {
      for (let i = 0; i < maxTabs; i++) {
        await page.keyboard.press('Tab')
        const matched = await page.evaluate(
          (sel) => Boolean(document.activeElement?.matches(sel)),
          selector,
        )
        if (matched) return
      }
      throw new Error(`Could not Tab to ${selector} within ${maxTabs} presses`)
    }

    await tabTo('.walkthrough-banner .btn-ghost')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Replay quick tour' })).toBeVisible()

    await tabTo('.guided-path-action a[href="/command?intent=report"]')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/command/)

    // The URL changes before SessionGate finishes checking the session.
    const start = page.getByRole('button', { name: 'Start demo session' })
    await expect(start).toBeVisible()
    await expect(start).toBeEnabled()
    await tabTo('form.session-start-form button[type="submit"]')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Report emergency' })).toBeVisible()

    await tabTo('dialog[open] button[type="submit"]')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/incidents\/[0-9a-f-]+$/)

    // Step through classified -> dispatched -> acked -> allocated -> responding -> resolved
    const primary = page.locator('.next-action-primary .primary')
    for (const expected of [
      'Next: Send emergency notifications →',
      'Next: Confirm receipt from Hospital →',
      'Next: Allocate required resources →',
      'Next: Mark units responding →',
      'Next: Resolve emergency →',
    ]) {
      await expect(primary).toHaveText(expected)
      await expect(page.locator('.next-action-card')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(primary).toBeFocused()
      await page.keyboard.press('Enter')
    }
    await expect(page.locator('.incident-controls')).toContainText('RESOLVED')
    await assertAxeAndFit(page)
  } finally {
    await context.close()
  }
})

for (const [width, height] of [
  [1366, 768],
  [1440, 900],
  [1920, 1080],
] as const) {
  test(`M02-A dock, single action and idle history at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const primary = page.locator('main .primary:visible')
    const dock = page.locator('.next-action-card')
    const map = page.locator('.incident-network-map [data-node]')
    async function clickStage(label: string) {
      const box = await stage(label)
      // Locator.click can scroll a sticky button before the click. Hit its measured
      // center directly so an offscreen or covered action cannot pass by scrolling.
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    }
    async function stage(label: string) {
      await expect(primary).toHaveCount(1)
      await expect(primary).toContainText(label)
      await expect(primary).toBeEnabled()
      await expect(dock).toBeFocused()
      // Inspect before clicking. Playwright would otherwise scroll for us.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      const box = await primary.boundingBox()
      expect(box).not.toBeNull()
      if (!box) throw new Error('Missing primary action')
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.y + box.height).toBeLessThanOrEqual(height)
      expect(await page.evaluate(() => scrollY)).toBe(0)
      return box
    }

    await page.goto('/')
    await expect(primary).toHaveCount(1)
    await expect(primary).toHaveText('Report an emergency →')
    await expect(primary).toBeInViewport({ ratio: 1 })
    await page.getByRole('link', { name: 'Open command center' }).click()
    await expect(primary).toHaveText('Start demo session')
    await expect(page.getByLabel(/Optional scenario seed/)).toBeHidden()
    await primary.click()
    await stage('Report emergency')
    await expect(page.locator('.idle-network')).toContainText('36 devices · 34 links')
    await expect(map).toHaveCount(0)
    await primary.click()
    await expect(primary).toHaveText('Submit report')
    await expect(page.getByLabel('Where did it happen?')).toBeVisible()
    await primary.click()
    await expect(map).toHaveCount(36)
    await clickStage('Send emergency notifications')
    await expect(page.locator('.player')).toContainText('Message to Hospital')
    await expect(page.locator('.state-success')).not.toContainText('shortage')
    await clickStage('Confirm receipt from Hospital')
    await expect(page.locator('.player')).toContainText('Reply from Hospital')
    await expect(page.locator('.incident-communication')).not.toContainText(/sim 0s/i)
    for (const label of [
      'Allocate required resources',
      'Mark units responding',
      'Resolve emergency',
    ]) {
      await clickStage(label)
    }
    await stage('Review session analytics')
    await expect(map).toHaveCount(0)
    await page.getByText('Review network history').click()
    await expect(map).toHaveCount(36)
    await page.getByRole('button', { name: 'Replay communication' }).click()
    await expect
      .poll(async () => {
        const player = await page.locator('.player').boundingBox()
        const card = await dock.boundingBox()
        return player && card && player.y >= card.y + card.height && player.y < height
      })
      .toBe(true)
    await page.keyboard.press('Control+Home')
    await page.getByRole('link', { name: 'Back to command center' }).click()
    await stage('Review analytics')
    await expect(page.getByRole('link', { name: /Last incident/ })).toBeVisible()
    await expect(map).toHaveCount(0)
    const history = page.getByText('Review network history')
    await history.click()
    await expect(map).toHaveCount(36)
    await expect(primary).toHaveCount(1)
    await page.keyboard.press('End')
    await expect(primary).toBeInViewport({ ratio: 1 })
    await history.click()
    await expect(map).toHaveCount(0)
  })

  test(`CTO-64 raw-coordinate dock clicks keep scroll position stable at ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const primary = page.locator('main .primary:visible')
    const dock = page.locator('.next-action-card')
    const map = page.locator('.incident-network-map [data-node]')

    async function waitSettled() {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
    }

    async function rawClickDock(label: string, expectedY: number) {
      await expect(primary).toHaveCount(1)
      await expect(primary).toContainText(label)
      await expect(primary).toBeEnabled()
      await expect(dock).toBeFocused()
      await waitSettled()
      expect(await page.evaluate(() => scrollY)).toBe(expectedY)
      const box = await primary.boundingBox()
      if (!box) throw new Error(`Missing primary action for ${label}`)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(height)
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    }

    await page.goto('/command')
    await page.getByRole('button', { name: 'Start demo session' }).click()
    await page.getByRole('button', { name: /Report emergency/ }).first().click()
    await page.getByRole('button', { name: 'Submit report' }).click()
    await expect(map).toHaveCount(36)

    await rawClickDock('Send emergency notifications', 0)
    await expect(page.locator('.player')).toContainText('Message to Hospital')
    await rawClickDock('Confirm receipt from Hospital', 0)
    await expect(page.locator('.player')).toContainText('Reply from Hospital')
    for (const label of [
      'Allocate required resources',
      'Mark units responding',
      'Resolve emergency',
    ]) {
      await rawClickDock(label, 0)
    }
    await expect(primary).toContainText('Review session analytics')
    await waitSettled()
    expect(await page.evaluate(() => scrollY)).toBe(0)

    await page.goto('/command')
    await page.getByRole('button', { name: /Generate Medical small/ }).click()
    await page.getByRole('link', { name: /Next: Open/ }).click()
    await expect(map).toHaveCount(36)
    await expect(primary).toContainText('Send emergency notifications')
    await expect(dock).toBeFocused()
    await page.evaluate(() => window.scrollTo(0, 400))
    await waitSettled()
    await rawClickDock('Send emergency notifications', 400)
    await expect(page.locator('.player')).toContainText('Message to Hospital')
    await expect(page.locator('.state-success')).toBeVisible()
    await waitSettled()
    expect(await page.evaluate(() => scrollY)).toBe(400)
    const noticeBox = await page.locator('.state-success').boundingBox()
    const dockBox = await dock.boundingBox()
    expect(noticeBox).not.toBeNull()
    expect(dockBox).not.toBeNull()
    if (noticeBox && dockBox) {
      expect(noticeBox.y).toBeGreaterThanOrEqual(dockBox.y + dockBox.height)
    }
    await rawClickDock('Confirm receipt from Hospital', 400)
    await expect(page.locator('.player')).toContainText('Reply from Hospital')
    await waitSettled()
    expect(await page.evaluate(() => scrollY)).toBe(400)
  })
}
