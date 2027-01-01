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
        return { tag: el.tagName, cls: el.className?.toString?.() ?? '', right: Math.round(r.right), iw }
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
  await expect(page.locator('.incident-network-view')).not.toContainText('Go to command center')

  // Queue sits above the topology map (fixes OF-03)
  const order = await page.evaluate(() => {
    const queue = document.querySelector('.command-queue')
    const map = document.querySelector('.incident-network-view')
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
  await expect(page.locator('.incident-controls')).toContainText('Released · Hospital · 1 Ambulance')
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
  await page.goto(incidentUrl)
  await expect(page.locator('.incident-controls')).toContainText('ACTION NEEDED · RETRY')
  await expect(primaryBtn).toHaveText('Next: Retry delivery to Hospital →')
  await primaryBtn.click()
  await expect(primaryBtn).toHaveText('Next: Confirm receipt from Hospital →')
})
