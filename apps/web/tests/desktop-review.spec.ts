import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type TestInfo } from '@playwright/test'

const sizes = [
  { width: 1366, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]

async function capture(page: Page, info: TestInfo, name: string) {
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath(`${name}-viewport.png`) })
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true })
}

async function captureViewport(page: Page, info: TestInfo, name: string) {
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath(`${name}-viewport.png`) })
}

async function assertViewport(page: Page, viewport: (typeof sizes)[number]) {
  await page.setViewportSize(viewport)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

async function assertAxe(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}

test('desktop review captures every main page at laptop scale', async ({ page }, info) => {
  test.setTimeout(180_000)
  await page.setViewportSize(sizes[0])
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('status', { name: 'API health' })).toHaveText('API online')
  await capture(page, info, '01-home')
  await assertAxe(page)
  for (const [label, href, pathname] of [
    ['Report an emergency', '/command?intent=report', '/command'],
    ['Explore the network', '/network', '/network'],
    ['Learn a lab', '/labs', '/labs'],
  ]) {
    const link = page.getByRole('link', { name: new RegExp(label) })
    await expect(link).toHaveAttribute('href', href)
    await link.click()
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    expect(new URL(page.url()).pathname).toBe(pathname)
    await page.goto('/')
  }

  await page.goto('/command')
  await page.getByText('Advanced', { exact: true }).click()
  await page.getByLabel(/Optional scenario seed/).fill('505')
  await page.getByRole('button', { name: 'Start demo session' }).click()
  await expect(page.getByRole('button', { name: 'Report emergency' }).first()).toBeVisible()
  await expect(page.getByText('No incidents in this session yet')).toBeVisible()
  await capture(page, info, '02-command-center-empty')
  await assertAxe(page)

  await page.goto('/analytics')
  await expect(page.getByText('No incidents in the selected cohort')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Filtered cohort metrics' })).toContainText(
    'No attempts yet',
  )
  await expect(page.getByRole('region', { name: 'Filtered cohort metrics' })).toContainText(
    'Unavailable',
  )
  const emptySummaryBottom = await page
    .getByRole('region', { name: 'Filtered cohort metrics' })
    .evaluate((element) => element.getBoundingClientRect().bottom)
  expect(emptySummaryBottom).toBeLessThanOrEqual(768)
  await capture(page, info, '14-analytics-empty')
  await assertAxe(page)

  await page.goto('/command')
  await expect(page.getByRole('button', { name: 'Report emergency' }).first()).toBeVisible()

  await page.getByRole('button', { name: 'Report emergency' }).first().click()
  const reportDialog = page.getByRole('dialog', { name: 'Report emergency' })
  await expect(reportDialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(reportDialog).toBeHidden()

  await page.getByRole('button', { name: /Generate Disaster critical/ }).click()
  await expect(page.getByText('Scenario created: Disaster critical')).toBeVisible()
  await page.getByLabel('Status', { exact: true }).selectOption('resolved')
  await expect(page.getByText('No incidents match these filters')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('link', { name: 'Open incident', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Reset session' }).click()
  const resetDialog = page.getByRole('alertdialog', { name: 'Reset demo session' })
  await expect(resetDialog).toBeVisible()
  await resetDialog.getByRole('button', { name: 'Keep session' }).click()
  await expect(resetDialog).toBeHidden()

  const commandLayout = await page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector(selector)
      if (!element) throw new Error(`Missing command-center region: ${selector}`)
      const { x, y } = element.getBoundingClientRect()
      return { x, y }
    }
    return {
      queue: rect('.command-queue'),
      departments: rect('.command-departments'),
      activity: rect('.command-activity'),
    }
  })
  expect(commandLayout.activity.x).toBeLessThan(commandLayout.departments.x)
  expect(commandLayout.activity.y).toBeGreaterThan(commandLayout.queue.y)
  const cardTops = await page
    .locator('.command-departments .dept-status-card')
    .evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().top)))
  expect(cardTops).toHaveLength(4)
  expect(cardTops[0]).toBe(cardTops[1])
  expect(cardTops[2]).toBe(cardTops[3])

  await capture(page, info, '03-command-center-active')
  await assertAxe(page)

  await page.getByRole('link', { name: 'Open generated incident' }).click()
  await expect(page.getByText('Classification score: 11 / 11')).toBeVisible()
  const incidentPath = new URL(page.url()).pathname
  const operatorActionBottoms = await page
    .locator('.incident-controls button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().bottom))
  expect(Math.max(...operatorActionBottoms)).toBeLessThanOrEqual(768)
  await capture(page, info, '03-incident-classified')
  await assertAxe(page)
  await page.getByRole('button', { name: 'Send emergency notifications' }).click()
  await expect(page.locator('.state-success').getByText('What changed')).toBeVisible()
  const evidenceToggles = page.locator('.notif-card details > summary')
  for (let i = 0; i < (await evidenceToggles.count()); i++) {
    await evidenceToggles.nth(i).click()
  }
  await expect(
    page.getByText(/Historical delivery trace \(Attempt 1, topology rev 0\)/),
  ).toHaveCount(4)
  const timelineRows = await page.locator('.timeline-item').evaluateAll((items) =>
    items.slice(0, 2).map((item) => {
      const { x, y } = item.getBoundingClientRect()
      return { x, y }
    }),
  )
  expect(timelineRows).toHaveLength(2)
  expect(timelineRows[0].x).toBeLessThan(timelineRows[1].x)
  expect(timelineRows[0].y).toBe(timelineRows[1].y)
  await capture(page, info, '04-incident-dispatched')
  await assertAxe(page)

  for (const department of ['Fire', 'Hospital', 'Police', 'Rescue']) {
    await page.getByRole('button', { name: `Acknowledge ${department}` }).click()
    await expect(
      page.getByText(`${department} notification acknowledged via return path`),
    ).toBeVisible()
  }
  await capture(page, info, '05-incident-acknowledged')
  await assertAxe(page)

  await page.getByRole('button', { name: 'Allocate required resources' }).click()
  await expect(page.getByText('Full demand allocated')).toHaveCount(4)
  await capture(page, info, '06-incident-allocated')
  await assertAxe(page)

  await page.getByRole('button', { name: '+15s' }).click()
  await expect(page.getByText('Simulated time: 15s')).toBeVisible()
  await page.getByRole('button', { name: 'Mark units responding' }).click()
  await expect(page.getByText(/Incident transitioned to responding/)).toBeVisible()
  await capture(page, info, '07-incident-responding')
  await assertAxe(page)

  await page.getByRole('button', { name: 'Resolve emergency' }).click()
  await expect(page.getByText(/Incident transitioned to resolved/)).toBeVisible()
  await expect(
    page.getByText('All active allocated resource units were released once.'),
  ).toBeVisible()
  await capture(page, info, '08-incident-resolved')
  await assertAxe(page)

  await page.goto('/network')
  await expect(page.locator('.equipment')).toHaveCount(36)
  await capture(page, info, '05-network')
  await assertAxe(page)
  const operationBoxes = await page.locator('.network-operation-grid > *').evaluateAll((items) =>
    items.map((item) => {
      const { x, y, width } = item.getBoundingClientRect()
      return { x, y, width }
    }),
  )
  expect(operationBoxes).toHaveLength(2)
  expect(operationBoxes[1].x).toBeGreaterThan(operationBoxes[0].x)
  expect(operationBoxes[1].y).toBe(operationBoxes[0].y)

  await page.getByLabel('Inspect a device').selectOption('HRouter')
  await expect(page.locator('.explorer .insight')).toContainText('HRouter')
  await capture(page, info, '06-network-inspector')
  await page.getByLabel('Department filter').selectOption('Hospital')
  const hospitalViewDevices = await page.locator('.equipment').count()
  expect(hospitalViewDevices).toBeGreaterThan(6)
  expect(hospitalViewDevices).toBeLessThan(36)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(page.getByLabel('Inspect a device')).toHaveValue('CentralRouter')
  const diagram = page.locator('.explorer .diagram-scroll svg')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(diagram).toHaveAttribute('width', '150%')
  await page.getByRole('button', { name: 'Fit diagram' }).click()
  await expect(diagram).toHaveAttribute('width', '100%')

  await page.getByRole('button', { name: 'Trace modeled route' }).click()
  const networkTrace = page.getByRole('region', { name: 'Modeled trace result' })
  const networkPlayer = page.getByRole('region', { name: 'Trace playback' })
  await expect(networkTrace).toContainText(/Class primary · Cost 1/)
  await expect(networkPlayer).toContainText('Current trace')
  const resultAndPlaybackOrder = await Promise.all([
    networkTrace.evaluate((element) => element.getBoundingClientRect().top),
    networkPlayer.evaluate((element) => element.getBoundingClientRect().top),
  ])
  expect(resultAndPlaybackOrder[0]).toBeLessThan(resultAndPlaybackOrder[1])
  await capture(page, info, '07-network-primary')
  await assertAxe(page)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await capture(page, info, '08-network-playback')
  await assertAxe(page)

  await page.getByRole('button', { name: 'Disable link-26 Hospital uplink' }).click()
  await expect(page.getByText('Reachable (backup)')).toBeVisible()
  await expect(networkPlayer).toContainText('Historical trace')
  await networkPlayer.getByRole('button', { name: 'Recalculate' }).click()
  await expect(networkTrace).toContainText('Backup path')
  await networkTrace.getByText('Route details and access rules').click()
  await expect(networkTrace.getByText('link-33', { exact: true }).first()).toBeVisible()
  await expect(networkTrace).toContainText(/Cost 101/)
  await capture(page, info, '09-network-backup')
  await assertAxe(page)

  await page.getByRole('button', { name: 'Disable link-33 Hospital to Police backup' }).click()
  await expect(networkPlayer).toContainText('Historical trace')
  await networkPlayer.getByRole('button', { name: 'Recalculate' }).click()
  await expect(networkTrace).toContainText('Unreachable')
  await expect(networkTrace).toContainText(/Cost Unreachable/)
  await capture(page, info, '10-network-unreachable')
  await assertAxe(page)

  await page.getByRole('button', { name: 'Restore link-26 Hospital uplink' }).click()
  await expect(page.getByText('link-26 restored at topology revision 3.')).toBeVisible()
  await page.getByRole('button', { name: 'Restore link-33 Hospital to Police backup' }).click()
  await expect(page.getByText('link-33 restored at topology revision 4.')).toBeVisible()
  await networkPlayer.getByRole('button', { name: 'Recalculate' }).click()
  await expect(networkTrace).toContainText(/Class primary · Cost 1/)
  await expect(networkPlayer).toContainText('Current trace')
  await capture(page, info, '11-network-restored')
  await assertAxe(page)

  await page.goto('/labs')
  await capture(page, info, '07-lab-index')
  await assertAxe(page)
  for (const slug of ['vlan', 'dhcp', 'dns-http', 'ftp-email', 'ospf', 'nat-acl']) {
    await page.goto(`/labs/${slug}`)
    const player = page.getByRole('region', { name: 'Trace playback' })
    await expect(player).toContainText('Step 1 of')
    await expect(player.locator('.player-controls')).toBeVisible()
    for (const label of ['Previous', 'Play', 'Next', 'Replay']) {
      await expect(player.getByRole('button', { name: label, exact: true })).toBeVisible()
    }
    if (slug === 'vlan') {
      await expect(player).toContainText('Enter the access port')
      await expect(player).toContainText('Untagged')
      await expect(player).toContainText('VLAN 10')
      await capture(page, info, 'lab-vlan-untagged')
    }
    if (slug === 'dhcp') {
      await player.focus()
      await expect(player).toContainText('Discover')
      await expect(player.locator('.insight')).toContainText('255.255.255.255')
      await captureViewport(page, info, 'lab-dhcp-discover')
    }
    if (slug === 'dns-http') {
      await player.focus()
      await expect(player.locator('.insight h2')).toHaveText('DNS query')
      await expect(player.locator('.insight')).toContainText(':53')
      await captureViewport(page, info, 'lab-dns-query')
    }
    const controlsAndStage = await Promise.all([
      player
        .locator('.player-controls')
        .evaluate((element) => element.getBoundingClientRect().bottom),
      player.locator('.studio').evaluate((element) => element.getBoundingClientRect().top),
    ])
    expect(controlsAndStage[0]).toBeLessThanOrEqual(controlsAndStage[1])
    await player.focus()
    await page.keyboard.press('ArrowRight')
    if (slug === 'vlan') {
      await expect(player).toContainText('Tag the trunk')
      await expect(player).toContainText('802.1Q')
      await expect(player).toContainText('link-19')
    }
    await capture(page, info, `lab-${slug}`)
    await assertAxe(page)
    if (slug === 'dhcp') {
      await expect(player).toContainText('Offer')
      await captureViewport(page, info, 'lab-dhcp-offer')
      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player).toContainText('Request')
      await captureViewport(page, info, 'lab-dhcp-request')
      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player).toContainText('ACK')
      await captureViewport(page, info, 'lab-dhcp-ack')
    }
    if (slug === 'dns-http') {
      await expect(player.locator('.insight h2')).toHaveText('DNS answer')
      await expect(player.locator('.insight')).toContainText('192.168.50.20')
      for (let i = 0; i < 4; i++) await player.getByRole('button', { name: 'Next' }).click()
      await expect(player).toContainText('Step 6 of 7')
      await expect(player.locator('.insight h2')).toHaveText('HTTP GET')
      await expect(player.locator('.insight')).toContainText('192.168.50.20:80')
      await expect(player.locator('.insight')).toContainText('TCP')
      await captureViewport(page, info, 'lab-http-get')
    }
    if (slug === 'ftp-email') {
      await expect(player.locator('.insight h2')).toHaveText('Active FTP data')
      await expect(player.locator('.insight')).toContainText('separate connection')
      await captureViewport(page, info, 'lab-ftp-active-data')
      await assertAxe(page)
      await page.getByLabel('Scenario').selectOption('staff')
      await expect(player.locator('.insight h2')).toHaveText('Stopped · FTP control')
      await expect(player.locator('.insight')).toContainText(/blocked by acl/i)
      await expect(player.locator('[data-marker="packet"]')).toHaveCount(0)
      await captureViewport(page, info, 'lab-ftp-blocked')
      await page.getByLabel('Scenario').selectOption('mail')
      await expect(player.locator('.insight h2')).toHaveText('SMTP submission')
      await expect(player.locator('.insight')).toContainText(':25')
      await captureViewport(page, info, 'lab-mail-smtp')
      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player.locator('.insight h2')).toHaveText('POP3 retrieval')
      await expect(player.locator('.insight')).toContainText(':110')
      await captureViewport(page, info, 'lab-mail-pop3')
    }
    if (slug === 'ospf') {
      const beforeSimTime = await page.evaluate(
        async () => (await (await fetch('/api/v1/session')).json()).data.sim_time_s,
      )
      const controls = page.locator('.lab-ospf-controls')
      const [playerBox, controlsBox] = await Promise.all([
        player.evaluate((element) => {
          const { x, y, right } = element.getBoundingClientRect()
          return { x, y, right }
        }),
        controls.evaluate((element) => {
          const { x, y } = element.getBoundingClientRect()
          return { x, y }
        }),
      ])
      expect(controlsBox.x).toBeGreaterThan(playerBox.right)
      expect(Math.abs(controlsBox.y - playerBox.y)).toBeLessThanOrEqual(2)
      const linkOrder = await controls
        .locator('.link-control-row strong')
        .evaluateAll((labels) => labels.map((label) => label.textContent?.trim()))
      expect(linkOrder).toHaveLength(7)
      expect(linkOrder.slice(0, 2)).toEqual(['link-26', 'link-33'])
      await expect(player.locator('.insight h2')).toHaveText('Examine CentralRouter → HRouter')
      await expect(player.locator('.insight')).toContainText('illustrative model')
      await expect(player.locator('.distances')).toContainText('CentralRouter0Settled')
      await expect(player.locator('.distances')).toContainText(
        'Predecessor of HRouter · CentralRouter',
      )
      await expect(player.locator('[data-marker="candidate"]')).toHaveCount(1)
      await captureViewport(page, info, 'lab-ospf-dijkstra')

      await player.getByRole('button', { name: 'Previous' }).click()
      await expect(player.locator('.insight h2')).toHaveText('Examine CentralRouter → FRouter')
      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player.locator('.insight h2')).toHaveText('Examine CentralRouter → HRouter')

      const advanceToEnd = async () => {
        const next = player.getByRole('button', { name: 'Next' })
        while (await next.isEnabled()) await next.click()
      }
      await advanceToEnd()
      await player.getByRole('button', { name: 'Previous' }).click()
      await expect(player.locator('.insight h2')).toHaveText('Settle HRouter')
      await expect(player.locator('.distances')).toContainText('HRouter1Settled')
      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player).toContainText('Primary route · cost 1')
      await expect(player.locator('.insight')).toContainText('Illustrative cost1')
      await expect(player.locator('.insight')).toContainText('Observed cost0')
      await captureViewport(page, info, 'lab-ospf-primary')

      await controls.getByRole('button', { name: 'Disable link-26 Hospital uplink' }).click()
      await expect(player).toContainText('Historical trace')
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('Backup route · cost 101')
      await expect(player.locator('.insight')).toContainText('PRouter → HRouter')
      await expect(player.locator('.insight')).toContainText('Observed cost100')
      await captureViewport(page, info, 'lab-ospf-backup')
      await assertAxe(page)

      await controls
        .getByRole('button', { name: 'Disable link-33 Hospital to Police backup' })
        .click()
      await expect(player).toContainText('Historical trace')
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('unreachable')
      await expect(player.locator('[data-marker="packet"]')).toHaveCount(0)
      await captureViewport(page, info, 'lab-ospf-unreachable')
      await assertAxe(page)

      await controls.getByRole('button', { name: 'Restore link-26 Hospital uplink' }).click()
      await expect(page.getByText(/link-26 restored at topology revision/)).toBeVisible()
      await controls
        .getByRole('button', { name: 'Restore link-33 Hospital to Police backup' })
        .click()
      await expect(page.getByText(/link-33 restored at topology revision/)).toBeVisible()
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('Primary route · cost 1')
      await captureViewport(page, info, 'lab-ospf-restored')

      await controls.getByRole('button', { name: 'Disable link-30 Central backbone' }).click()
      await expect(player).toContainText('Historical trace')
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('unreachable')
      await controls.getByRole('button', { name: 'Restore link-30 Central backbone' }).click()
      await expect(page.getByText(/link-30 restored at topology revision/)).toBeVisible()
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('Primary route · cost 1')

      await page.getByLabel('Scenario').selectOption('fire')
      await expect(player).toContainText('fire · Revision')
      await expect(player).toContainText('Current trace')
      await expect(controls).toContainText('Fire route · Primary, then backup')
      const fireOrder = await controls
        .locator('.link-control-row strong')
        .evaluateAll((labels) => labels.map((label) => label.textContent?.trim()))
      expect(fireOrder.slice(0, 2)).toEqual(['link-28', 'link-34'])
      await controls.getByRole('button', { name: 'Disable link-28 Fire uplink' }).click()
      await expect(player).toContainText('Historical trace')
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('Backup route · cost 101')
      await expect(player.locator('.insight')).toContainText('RRouter → FRouter')
      await controls.getByRole('button', { name: 'Disable link-34 Fire to Rescue backup' }).click()
      await expect(player).toContainText('Historical trace')
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('unreachable')
      await controls.getByRole('button', { name: 'Restore link-28 Fire uplink' }).click()
      await expect(page.getByText(/link-28 restored at topology revision/)).toBeVisible()
      await controls.getByRole('button', { name: 'Restore link-34 Fire to Rescue backup' }).click()
      await expect(page.getByText(/link-34 restored at topology revision/)).toBeVisible()
      await player.getByRole('button', { name: 'Recalculate' }).click()
      await expect(player).toContainText('Current trace')
      await advanceToEnd()
      await expect(player).toContainText('Primary route · cost 1')

      const afterSimTime = await page.evaluate(
        async () => (await (await fetch('/api/v1/session')).json()).data.sim_time_s,
      )
      expect(afterSimTime).toBe(beforeSimTime)
    }
    if (slug === 'nat-acl') {
      const patPanel = player.locator('.pat-panel')
      await expect(patPanel).toContainText('HStaff1')
      await expect(patPanel).toContainText('192.168.10.11:49152')
      await expect(patPanel).toContainText('203.0.113.1:40001')
      await expect(patPanel).toContainText('8.8.8.8:80')
      await expect(patPanel).toContainText('Overload added')

      await player.getByRole('button', { name: 'Next' }).click()
      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player.locator('.insight h2')).toHaveText('Overload the outside interface')
      await expect(patPanel).toContainText('HOp1')
      await expect(patPanel).toContainText('192.168.11.11:49152')
      await expect(patPanel).toContainText('203.0.113.1:40002')
      await expect(patPanel.locator('tbody tr')).toHaveCount(2)
      await patPanel.scrollIntoViewIfNeeded()
      await capture(page, info, 'lab-nat-pat-table')

      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player.locator('.insight h2')).toHaveText('Match the reply')
      await expect(patPanel).toContainText('Matched reply')
      await player.getByRole('button', { name: 'Next' }).click()
      await expect(player.locator('.insight h2')).toHaveText('Reverse the translation')
      await expect(player.locator('.insight')).toContainText(
        '192.168.10.11:49152 receives this reply',
      )
      await expect(patPanel).toContainText('Reversed to client')
      await captureViewport(page, info, 'lab-nat-reverse')
      await assertAxe(page)

      await page.getByLabel('Scenario').selectOption('staff')
      await expect(player.locator('.insight h2')).toHaveText('Stopped · FTP control')
      await expect(player.locator('.insight')).toContainText(/blocked by acl/i)
      await expect(player.locator('.insight')).toContainText(
        'SERVER-ACCESS · CentralRouter:GigabitEthernet0/1 out · deny',
      )
      await expect(player.locator('.insight')).toContainText('TCP')
      await expect(player.locator('.insight')).toContainText('192.168.50.30:21')
      await expect(player.locator('[data-marker="packet"]')).toHaveCount(0)
      await captureViewport(page, info, 'lab-nat-acl-staff-denied')
      await assertAxe(page)

      await page.getByLabel('Scenario').selectOption('operations')
      await expect(player.locator('.insight h2')).toHaveText('FTP control')
      await expect(player.locator('.insight')).toContainText('permitted')
      await expect(player.locator('.insight')).toContainText(
        'SERVER-ACCESS · CentralRouter:GigabitEthernet0/1 out · permit',
      )
      await expect(player.locator('.insight')).toContainText('TCP')
      await expect(player.locator('.insight')).toContainText('192.168.50.30:21')
      await captureViewport(page, info, 'lab-nat-acl-ops-permitted')
      await assertAxe(page)
    }
  }

  await page.goto('/analytics')
  await expect(page.getByRole('heading', { name: 'Analytics', exact: true })).toBeVisible()
  const cohortMetrics = page.getByRole('region', { name: 'Filtered cohort metrics' })
  await expect(cohortMetrics).toContainText('Total incidents1')
  await expect(cohortMetrics).toContainText('100%')
  await expect(cohortMetrics).toContainText('4 delivered / 4 attempts (0 failed)')
  await expect(cohortMetrics).toContainText('15s')
  await expect(cohortMetrics).toContainText('Included: 1 · Excluded unresponded: 0')
  await expect(cohortMetrics).toContainText('Replies received: 4 · Messages delivered: 4 (0 awaiting reply)')
  const summaryBottom = await cohortMetrics.evaluate(
    (element) => element.getBoundingClientRect().bottom,
  )
  expect(summaryBottom).toBeLessThanOrEqual(768)
  await capture(page, info, '14-analytics')
  await assertAxe(page)

  await page.getByLabel('Incident type').selectOption('medical')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByText('No incidents in the selected cohort')).toBeVisible()
  await expect(cohortMetrics).toContainText('Unavailable')
  await expect(page.locator('.chart-figure table').first()).toContainText('Unavailable')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(cohortMetrics).toContainText('Resolved: 1 · Cancelled: 0')

  const todayUtc = new Date().toISOString().slice(0, 10)
  await page.getByLabel('From date (UTC)').fill(todayUtc)
  await page.getByLabel('To date (UTC)').fill(todayUtc)
  await page.getByLabel('Incident type').selectOption('disaster')
  await page.getByLabel('Incident status').selectOption('resolved')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(cohortMetrics).toContainText('Resolved: 1 · Cancelled: 0')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(cohortMetrics).toContainText('Total incidents1')

  for (const route of [
    '/',
    '/command',
    incidentPath,
    '/network',
    '/labs',
    '/labs/ospf',
    '/analytics',
  ]) {
    await page.goto(route)
    for (const viewport of sizes) await assertViewport(page, viewport)
  }
  expect(pageErrors).toEqual([])
})
