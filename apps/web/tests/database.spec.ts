import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

function shouldCaptureEvidence() {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  return proc?.env?.CAPTURE_EVIDENCE === '1'
}

async function capture(page: Page, filename: string, fullPage = true) {
  if (!shouldCaptureEvidence()) return
  await page.mouse.move(0, 0)
  await page.screenshot({ path: `../../docs/evidence/m04/${filename}`, fullPage })
}

async function assertAccessibleAndFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect(page.getByText(/No real emergency dispatch/)).toBeVisible()
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}

async function startUiSession(page: Page, seed?: string) {
  await page.goto('/command')
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
  if (seed !== undefined) {
    await page.getByLabel(/Optional scenario seed/).fill(seed)
  }
  await page.getByRole('button', { name: 'Start demo session' }).click()
  await expect(page.getByRole('button', { name: 'Report emergency' }).first()).toBeVisible()
}

test('Journeys A, F, G, I and reset: complete visible emergency lifecycle, isolation, analytics, and reset', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
  await capture(page, '01-landing-page.png')

  await page.getByRole('link', { name: 'Open command center' }).click()
  await expect(page.getByRole('heading', { name: 'Command center' })).toBeVisible()
  await page.getByLabel(/Optional scenario seed/).fill('42')
  await page.getByRole('button', { name: 'Start demo session' }).click()
  await expect(page.getByRole('button', { name: 'Report emergency' }).first()).toBeVisible()
  await expect(page.getByText('No incidents in this session yet')).toBeVisible()
  await capture(page, '02-empty-command-center.png')

  const cookies = await page.context().cookies()
  expect(cookies.find((c) => c.name === 'rescuenet')?.httpOnly).toBe(true)

  // Verify Report dialog inline validation and capture screenshot
  await page.getByRole('button', { name: 'Report emergency' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Report emergency' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Affected count (0 to 100)').fill('120')
  await dialog.getByRole('button', { name: 'Submit report' }).click()
  await expect(
    dialog.getByText('Affected count must be a whole number from 0 to 100.').first(),
  ).toBeVisible()
  await dialog.getByLabel('Affected count (0 to 100)').fill('12')
  await dialog
    .getByLabel('Fictional description (optional)')
    .fill('Classroom multi-department training drill')
  await capture(page, '04-emergency-report-form.png', false)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  // Generate disaster_critical scenario via UI
  await page.getByRole('button', { name: /Generate Disaster critical/ }).click()
  await expect(page.getByText('Scenario created: Disaster critical')).toBeVisible()
  await expect(page.getByRole('button', { name: /Generate Disaster critical/ })).toBeEnabled()
  await capture(page, '03-populated-command-center.png')

  await page.setViewportSize({ width: 360, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await capture(page, '12-mobile-command-center.png')
  await page.setViewportSize({ width: 1440, height: 900 })

  // Open incident detail via UI
  await page.getByRole('link', { name: 'Open generated incident' }).click()
  await expect(page).toHaveURL(/\/incidents\/[0-9a-f-]+$/)
  const incidentUrl = page.url()
  await expect(page.getByText('Classification score: 11 / 11')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Acknowledge Hospital' })).toBeDisabled()
  await capture(page, '05-critical-incident-detail.png')

  await page.setViewportSize({ width: 360, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await capture(page, '13-mobile-incident-detail.png')
  await page.setViewportSize({ width: 1440, height: 900 })

  // Dispatch notifications -> 4 delivered, 0 units allocated yet
  await page.getByRole('button', { name: 'Send emergency notifications' }).click()
  await expect(page.getByText('What changed')).toBeVisible()
  await expect(page.getByText('Attempts: 1 / 5')).toHaveCount(4)

  // Acknowledge all 4 delivered notifications
  for (const dept of ['Fire', 'Hospital', 'Police', 'Rescue']) {
    await page.getByRole('button', { name: `Acknowledge ${dept}` }).click()
    await expect(page.getByText(`${dept} notification acknowledged via return path`)).toBeVisible()
  }

  // Dispatch again -> allocate required resources
  await page.getByRole('button', { name: 'Allocate required resources' }).click()
  await expect(page.getByText('Allocated 2 rescue team to Rescue.')).toBeVisible()

  // Journey F: reload preserves session, incident status, notifications, and allocations
  await page.reload()
  await expect(page.getByText('Classification score: 11 / 11')).toBeVisible()
  await expect(page.getByText('Attempts: 1 / 5')).toHaveCount(4)
  await expect(page.getByText('Full demand allocated')).toHaveCount(4)

  // Journey G: separate browser context owns its isolated session
  const otherContext = await browser.newContext({ baseURL })
  const otherPage = await otherContext.newPage()
  try {
    await startUiSession(otherPage, '77')
    await expect(otherPage.getByText('No incidents in this session yet')).toBeVisible()
    await otherPage.goto(incidentUrl)
    await expect(otherPage.getByText('Incident not found in this session')).toBeVisible()
  } finally {
    await otherContext.close()
  }

  // Advance simulated clock by 15s -> mark responding -> resolve
  await page.getByRole('button', { name: '+15s' }).click()
  await expect(page.getByText('Simulated time: 15s')).toBeVisible()
  await page.getByRole('button', { name: 'Mark units responding' }).click()
  await page.getByText('Incident ID and times').click()
  await expect(page.getByText('Responded sim: 15s')).toBeVisible()
  await page.getByRole('button', { name: 'Resolve emergency' }).click()
  await expect(
    page.getByText('All active allocated resource units were released once.'),
  ).toBeVisible()
  await capture(page, '09-resolved-incident.png')

  // Verify pools released back to command center
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Command center' })
    .click()
  await expect(page.getByText('Resolved: 1')).toBeVisible()
  await expect(page.getByText('3 / 3 available')).toHaveCount(2)
  await expect(page.getByText('4 / 4 available')).toHaveCount(2)

  // Journey I: verify analytics metrics and cohort filters
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Analytics' })
    .click()
  await expect(page.getByRole('heading', { name: 'Analytics', exact: true })).toBeVisible()
  await expect(page.getByText('Resolved: 1 · Cancelled: 0')).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Filtered cohort metrics' }).getByText('100%'),
  ).toBeVisible()
  await expect(page.getByText('4 succeeded / 4 attempts (0 failed)')).toBeVisible()
  await expect(page.getByText('15s', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Included: 1 · Excluded unresponded: 0')).toBeVisible()
  await capture(page, '10-analytics.png')

  // Filter empty cohort -> Unavailable rather than 0
  await page.getByLabel('Incident type').selectOption('medical')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByText('No incidents in the selected cohort')).toBeVisible()
  await expect(page.getByText('Unavailable').first()).toBeVisible()

  // Clear and verify UTC date filter includes today's resolved incident
  await page.getByRole('button', { name: 'Clear filters' }).click()
  const todayUtc = new Date().toISOString().slice(0, 10)
  await page.getByLabel('From date (UTC)').fill(todayUtc)
  await page.getByLabel('To date (UTC)').fill(todayUtc)
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByText('Resolved: 1 · Cancelled: 0')).toBeVisible()

  // Confirmed session reset via alertdialog
  await page.getByRole('button', { name: 'Reset session' }).click()
  const resetDialog = page.getByRole('alertdialog', { name: 'Reset demo session' })
  await expect(resetDialog).toBeVisible()
  await resetDialog.getByRole('button', { name: 'Confirm reset' }).click()
  await expect(resetDialog).toBeHidden()
  await expect(page.getByText('Simulated time: 0s')).toBeVisible()
  await expect(page.getByText('No incidents in the selected cohort')).toBeVisible()
})

test('Journeys B, C, D: network failover cost 101 via link-33, return-path ack error, and restore-and-retry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startUiSession(page, '101')

  // Journey B: Disable link-26 -> trace HTTP -> HOp1 shows link-33 and cost 101
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Network' })
    .click()
  await page.getByRole('button', { name: 'Disable link-26 Hospital uplink' }).click()
  await expect(page.getByText('link-26 disabled at topology revision 1.')).toBeVisible()
  await expect(page.getByText('Reachable (backup)')).toBeVisible()
  await expect(page.getByText('Modeled cost 101')).toBeVisible()
  await page.getByRole('button', { name: 'Trace modeled route' }).click()
  const traceRegion = page.getByRole('region', { name: 'Modeled trace result' })
  await expect(traceRegion).toBeVisible()
  await traceRegion.getByText('Route details and access rules').click()
  await expect(traceRegion.getByText('link-33', { exact: true }).first()).toBeVisible()
  await expect(traceRegion.getByText(/Cost 101/)).toBeVisible()
  await capture(page, '11-network-controls.png')

  // Report medical hospital incident through Report form and dispatch over backup link-33
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Command center' })
    .click()
  await page.getByRole('button', { name: 'Report emergency' }).first().click()
  const reportDialog = page.getByRole('dialog', { name: 'Report emergency' })
  await reportDialog.getByLabel('Incident type').selectOption('medical')
  await reportDialog.getByLabel('Site').selectOption('hospital')
  await reportDialog.getByLabel('Affected count (0 to 100)').fill('2')
  await reportDialog
    .getByLabel('Fictional description (optional)')
    .fill('Primary hospital uplink down; verifying link-33 failover.')
  await reportDialog.getByRole('button', { name: 'Submit report' }).click()
  await expect(page).toHaveURL(/\/incidents\/[0-9a-f-]+$/)
  const firstIncidentUrl = page.url()

  await page.getByRole('button', { name: 'Send emergency notifications' }).click()
  await expect(page.getByText('Backup path', { exact: true })).toBeVisible()
  await page.getByText('Delivery evidence').click()
  await expect(page.getByText('link-33', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/Route cost: 101/)).toBeVisible()
  await capture(page, '06-delivered-backup-path.png')

  // Journey D: break return path (disable link-33) -> ack fails clearly while preserving delivery -> restore -> ack succeeds
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Network' })
    .click()
  await page.getByRole('button', { name: 'Disable link-33 Hospital to Police backup' }).click()
  await expect(page.getByText('link-33 disabled at topology revision 2.')).toBeVisible()

  await page.goto(firstIncidentUrl)
  await expect(page.getByText(/historical delivered evidence remains preserved/)).toBeVisible()
  await page.getByRole('button', { name: 'Acknowledge Hospital' }).click()
  await expect(page.getByText('Acknowledge Hospital rejected')).toBeVisible()
  await expect(page.getByText('Delivered', { exact: true })).toBeVisible()

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Network' })
    .click()
  await page.getByRole('button', { name: 'Restore link-33 Hospital to Police backup' }).click()
  await expect(page.getByText('link-33 restored at topology revision 3.')).toBeVisible()
  await page.goto(firstIncidentUrl)
  await page.getByRole('button', { name: 'Acknowledge Hospital' }).click()
  await expect(page.getByText('Acknowledged', { exact: true })).toBeVisible()

  // Journey C: disable link-33 again (both down) -> unreachable -> restore -> retry succeeds
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Network' })
    .click()
  await page.getByRole('button', { name: 'Disable link-33 Hospital to Police backup' }).click()
  await expect(page.getByText('link-33 disabled at topology revision 4.')).toBeVisible()

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Command center' })
    .click()
  await page.getByRole('button', { name: /Generate Medical small/ }).click()
  await page.getByRole('link', { name: 'Open generated incident' }).click()
  const secondIncidentUrl = page.url()
  await page.getByRole('button', { name: 'Send emergency notifications' }).click()
  await expect(page.getByText('Attempts: 1 / 5')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry Hospital delivery' })).toBeEnabled()
  await capture(page, '07-unreachable-retry-controls.png')

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Network' })
    .click()
  await page.getByRole('button', { name: 'Restore link-26 Hospital uplink' }).click()
  await expect(page.getByText('link-26 restored at topology revision 5.')).toBeVisible()
  await page.getByRole('button', { name: 'Restore link-33 Hospital to Police backup' }).click()
  await expect(page.getByText('link-33 restored at topology revision 6.')).toBeVisible()

  await page.goto(secondIncidentUrl)
  await page.getByRole('button', { name: 'Retry Hospital delivery' }).click()
  await expect(page.getByText('Attempts: 2 / 5')).toBeVisible()
  await expect(page.getByText('Delivered', { exact: true })).toBeVisible()
})

test('Journey E: competing resource demands produce insufficient_capacity shortage and recover on cancellation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startUiSession(page, '202')

  await page.getByRole('button', { name: /Generate Fire multi/ }).click()
  await page.getByRole('link', { name: 'Open generated incident' }).click()
  const firstFireUrl = page.url()
  await page.getByRole('button', { name: 'Send emergency notifications' }).click()
  for (const dept of ['Fire', 'Hospital', 'Rescue']) {
    await page.getByRole('button', { name: `Acknowledge ${dept}` }).click()
    await expect(page.getByText(`${dept} notification acknowledged via return path`)).toBeVisible()
  }
  await page.getByRole('button', { name: 'Allocate required resources' }).click()
  await expect(page.getByText('Allocated 2 fire engine to Fire.')).toBeVisible()

  // Second critical fire needs 2 fire engines when only 1 remains
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Command center' })
    .click()
  await page.getByRole('button', { name: /Generate Fire multi/ }).click()
  await page.getByRole('link', { name: 'Open generated incident' }).click()
  const secondFireUrl = page.url()
  await page.getByRole('button', { name: 'Send emergency notifications' }).click()
  for (const dept of ['Fire', 'Hospital', 'Rescue']) {
    await page.getByRole('button', { name: `Acknowledge ${dept}` }).click()
    await expect(page.getByText(`${dept} notification acknowledged via return path`)).toBeVisible()
  }
  await page.getByRole('button', { name: 'Allocate required resources' }).click()
  await expect(page.getByText('Fire shortage: insufficient capacity.')).toBeVisible()
  await expect(page.getByText('insufficient capacity', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark units responding' })).toBeDisabled()
  await capture(page, '08-resource-shortage.png')

  // Cancel first incident to release 2 fire engines, then allocate remaining 1 on second incident
  await page.goto(firstFireUrl)
  await page.getByRole('button', { name: 'Cancel incident' }).click()
  await expect(
    page.getByText('All active allocated resource units were released once.'),
  ).toBeVisible()

  await page.goto(secondFireUrl)
  await page.getByRole('button', { name: 'Allocate required resources' }).click()
  await expect(page.getByText('Allocated 1 fire engine to Fire.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark units responding' })).toBeEnabled()
})

test('M06-UX first report can be resolved using Next action alone', async ({ page }) => {
  await startUiSession(page, '606')
  await page.getByRole('button', { name: 'Report emergency' }).first().click()
  await page.getByLabel('Affected count (0 to 100)').fill('1')
  await page.getByRole('button', { name: 'Submit report' }).click()
  const guide = page.locator('.incident-controls')
  await expect(guide).toContainText('classified automatically')
  await guide.getByRole('button', { name: 'Send emergency notifications' }).click()
  await expect(guide).toContainText('Waiting for Hospital')
  await guide.getByRole('button', { name: 'Confirm receipt from Hospital' }).click()
  await expect(guide).toContainText('All departments confirmed')
  await guide.getByRole('button', { name: 'Allocate required resources' }).click()
  await guide.getByRole('button', { name: 'Mark units responding' }).click()
  await page.getByRole('button', { name: '+15s' }).click()
  await expect(page.getByText('Simulated time: 15s')).toBeVisible()
  await guide.getByRole('button', { name: 'Resolve emergency' }).click()
  await expect(guide).toContainText('Released · Hospital · 1 Ambulance')
  await page.reload()
  await expect(guide).toContainText('Released · Hospital · 1 Ambulance')
})

test('Journey H: duplicate-click guard, uncertain retry idempotency key reuse, stale_version recovery, and 401 session expiry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startUiSession(page, '303')
  await page.getByRole('button', { name: /Generate Medical small/ }).click()
  await page.getByRole('link', { name: 'Open generated incident' }).click()
  const incidentId = new URL(page.url()).pathname.split('/').pop() ?? ''
  expect(incidentId).not.toBe('')

  // In-flight duplicate-click protection on Dispatch
  let dispatchRequests = 0
  let releaseDispatch = () => {}
  const dispatchGate = new Promise<void>((resolve) => {
    releaseDispatch = resolve
  })
  await page.route(
    `**/api/v1/incidents/${incidentId}/dispatch`,
    async (route) => {
      dispatchRequests += 1
      await dispatchGate
      await route.continue()
    },
    { times: 1 },
  )
  const dispatchBtn = page.getByRole('button', { name: 'Send emergency notifications' })
  await dispatchBtn.click()
  await expect(page.getByRole('button', { name: 'Dispatching…' })).toBeDisabled()
  releaseDispatch()
  await expect(page.getByText('Attempts: 1 / 5')).toBeVisible()
  expect(dispatchRequests).toBe(1)

  // Uncertain network abort on Ack preserves exact Idempotency-Key on Retry same request
  const ackKeys: string[] = []
  await page.route(
    `**/api/v1/incidents/${incidentId}/notifications/*/ack`,
    async (route) => {
      const key = route.request().headers()['idempotency-key']
      if (key) ackKeys.push(key)
      await route.abort('failed')
    },
    { times: 1 },
  )
  await page.getByRole('button', { name: 'Acknowledge Hospital' }).click()
  await expect(page.getByText(/timed out or lost connection/)).toBeVisible()

  await page.route(
    `**/api/v1/incidents/${incidentId}/notifications/*/ack`,
    async (route) => {
      const key = route.request().headers()['idempotency-key']
      if (key) ackKeys.push(key)
      await route.continue()
    },
    { times: 1 },
  )
  await page.getByRole('button', { name: 'Retry same request' }).click()
  await expect(page.getByText('Hospital notification acknowledged via return path')).toBeVisible()
  expect(ackKeys).toHaveLength(2)
  expect(ackKeys[0]).toBe(ackKeys[1])

  // Real stale_version recovery: advance incident version cleanly through API precondition before UI click
  const bumped = await page.evaluate(async (id) => {
    const sess = await (await fetch('/api/v1/session')).json()
    const cur = await (await fetch(`/api/v1/incidents/${id}`)).json()
    const res = await fetch(`/api/v1/incidents/${id}/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': sess.data.csrf_token,
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({ expected_version: cur.data.version }),
    })
    return res.status
  }, incidentId)
  expect(bumped).toBe(200)

  await page.getByRole('button', { name: 'Allocate required resources' }).click()
  await expect(page.getByText('Incident version changed')).toBeVisible()
  await expect(page.getByText('Full demand allocated')).toBeVisible()

  // 401 expiry recovery: clear HttpOnly cookie -> attempt clock step -> recovery UI
  await page.context().clearCookies()
  await page.getByRole('button', { name: '+5s' }).click()
  await expect(page.getByRole('heading', { name: 'Demo session expired' })).toBeVisible()
  await page.getByRole('button', { name: 'Start new demo session' }).click()
  await expect(page.getByRole('heading', { name: 'Incident detail' })).toBeVisible()
})

test('Journey J: keyboard navigation, 200-char wrapping, responsive overflow, and axe WCAG 2.2 AA audit', async ({
  page,
}) => {
  await startUiSession(page, '404')
  await page.getByRole('button', { name: 'Report emergency' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Report emergency' })
  await dialog
    .getByLabel('Fictional description (optional)')
    .fill('RescueScenarioToken_'.repeat(10))
  await dialog.getByRole('button', { name: 'Submit report' }).click()
  await expect(page).toHaveURL(/\/incidents\/[0-9a-f-]+$/)
  const detailUrl = page.url()

  // Keyboard modal check on Reset session alertdialog
  const resetBtn = page.getByRole('button', { name: 'Reset session' })
  await resetBtn.focus()
  await page.keyboard.press('Enter')
  const resetDialog = page.getByRole('alertdialog', { name: 'Reset demo session' })
  await expect(resetDialog).toBeVisible()
  await resetDialog.getByRole('button', { name: 'Keep session' }).click()
  await expect(resetDialog).toBeHidden()
  await expect(resetBtn).toBeFocused()

  const routes = ['/command', detailUrl, '/network', '/analytics']
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const url of routes) {
      await page.goto(url)
      await expect(page.getByRole('main')).toBeVisible()
      await assertAccessibleAndFits(page)
    }
  }
})

async function totals(page: Page) {
  return page.evaluate(async () => {
    const read = async (path: string) => (await (await fetch(`/api/v1/${path}`)).json()).data
    const session = await read('session')
    return {
      version: session.version,
      revision: session.topology_revision,
      incidents: (await read('incidents')).items.map((i: { id: string }) => i.id),
      events: (await read('events')).items.length,
    }
  })
}

test('a lost committed generation and reset replay the exact receipt, even after a later write', async ({
  page,
}) => {
  await startUiSession(page, '73')
  for (const path of ['incidents/generate', 'session/reset']) {
    const requests: string[] = []
    await page.route(
      `**/api/v1/${path}`,
      async (route) => {
        const req = route.request()
        requests.push(req.headers()['idempotency-key'] + req.postData())
        if (requests.length > 1) return route.continue()
        const committed = await route.fetch()
        expect(committed.status()).toBe(path === 'session/reset' ? 200 : 201)
        await route.abort('failed')
      },
      { times: 2 },
    )
    if (path === 'session/reset') {
      await page.getByRole('button', { name: 'Reset session' }).click()
      await page.getByRole('button', { name: 'Confirm reset' }).click()
    } else {
      await page.getByRole('button', { name: /Generate Medical small/ }).click()
    }
    await expect(page.getByText(/timed out or lost connection/)).toBeVisible()
    if (path === 'session/reset') {
      expect((await totals(page)).incidents).toHaveLength(0)
      const tab = await page.context().newPage()
      await tab.goto('/command')
      await tab.getByRole('button', { name: /Generate Fire multi/ }).click()
      await expect(tab.getByText('Scenario created: Fire multi')).toBeVisible()
      await tab.close()
    }
    const before = await totals(page)
    expect(before.incidents).toHaveLength(1)
    await page.getByRole('button', { name: 'Retry same request' }).click()
    await expect.poll(() => requests.length).toBe(2)
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    expect(requests[1]).toEqual(requests[0])
    expect(await totals(page)).toEqual(before)
  }
  await expect(page.getByText('Open or active: 1')).toBeVisible()
})

test('confirmed commands survive failed refreshes, recovery issues reads only', async ({
  page,
}) => {
  await startUiSession(page, '72')
  const writes: string[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET' && req.url().includes('/api/v1/')) writes.push(req.url())
  })
  async function confirm(name: string | RegExp, read = 'session') {
    const count = writes.length
    await page.route(`**/api/v1/${read}`, (route) => route.abort(), { times: 1 })
    await page.getByRole('button', { name }).click()
    await expect(page.getByText('Command confirmed. Data may be stale.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Retry same request' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Retry refresh' }).click()
    await expect(page.getByText(/Data may be stale/)).toHaveCount(0)
    expect(writes.length).toEqual(count + 1)
  }
  await confirm(/Generate Medical small/)
  await confirm('+5s')
  await page.getByRole('button', { name: 'Report emergency' }).click()
  await confirm('Submit report')
  await page.getByRole('button', { name: 'Send emergency notifications' }).click()
  await expect(page.getByText('Attempts: 1 / 5').first()).toBeVisible()
  await confirm('Acknowledge Hospital')
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Network' })
    .click()
  await expect(page.getByRole('button', { name: /Disable link-26/ })).toBeVisible()
  await confirm(/Disable link-26/, 'topology/state')
  await page.getByRole('button', { name: 'Reset session' }).click()
  await confirm('Confirm reset')
  expect((await totals(page)).incidents).toHaveLength(0)
})

test('header clock and reset stay disabled while post-write session refresh settles', async ({
  page,
}) => {
  await startUiSession(page, '74')
  let releaseRefresh!: () => void
  const refreshHeld = new Promise<void>((resolve) => {
    releaseRefresh = resolve
  })
  let armed = false
  await page.route('**/api/v1/departments', async (route) => {
    if (armed) {
      armed = false
      await refreshHeld
    }
    await route.continue()
  })

  armed = true
  await page.getByRole('button', { name: '+5s' }).click()
  await expect(page.getByText('Simulated time: 5s')).toBeVisible()
  await expect(page.getByRole('button', { name: '+30s' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Reset session' })).toBeDisabled()
  releaseRefresh()
  await expect(page.getByRole('button', { name: '+30s' })).toBeEnabled()
  await page.getByRole('button', { name: '+30s' }).click()
  await expect(page.getByText('Simulated time: 35s')).toBeVisible()
  await expect(page.getByText('Wait for the current command to finish.')).toHaveCount(0)
})
