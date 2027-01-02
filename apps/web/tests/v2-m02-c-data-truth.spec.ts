import AxeBuilder from '@axe-core/playwright'
import { type Download, type Page, expect, test } from '@playwright/test'

function shouldCapture() {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  return proc?.env?.V2_M02_C_CAPTURE === '1'
}

const EVIDENCE_DIR = '../../docs/evidence/v2-m02-c'

async function readDownload(download: Download): Promise<string> {
  const stream = (await download.createReadStream()) as unknown as {
    on: (event: 'data' | 'end' | 'error', listener: (chunk?: Uint8Array | Error) => void) => void
  }
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = []
    stream.on('data', (chunk) => {
      if (chunk instanceof Uint8Array) chunks.push(chunk)
    })
    stream.on('end', () => {
      const size = chunks.reduce((total, chunk) => total + chunk.length, 0)
      const bytes = new Uint8Array(size)
      let offset = 0
      for (const chunk of chunks) {
        bytes.set(chunk, offset)
        offset += chunk.length
      }
      resolve(new TextDecoder().decode(bytes))
    })
    stream.on('error', (error) =>
      reject(error instanceof Error ? error : new Error('Download stream failed.')),
    )
  })
}

async function assertAxe(page: Page) {
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])
}

async function startSession(page: Page, seed: string) {
  await page.goto('/command')
  await page.getByText('Advanced', { exact: true }).click()
  await page.getByLabel(/Optional scenario seed/).fill(seed)
  await page.getByRole('button', { name: 'Start demo session' }).click()
  await expect(page.getByRole('button', { name: 'Report emergency' }).first()).toBeVisible()
}

async function reportHospitalMedical(page: Page, description: string): Promise<string> {
  await page.goto('/command')
  await page.getByRole('button', { name: 'Report emergency' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Report emergency' })
  await dialog.getByLabel('Incident type').selectOption('medical')
  await dialog.getByLabel('Where did it happen?').selectOption('hospital')
  await dialog.getByLabel('Affected count (0 to 100)').fill('100')
  await dialog.getByLabel('Immediate danger').check()
  await dialog.getByLabel('Active hazard').check()
  await dialog.getByLabel('Blocked infrastructure').check()
  await dialog.getByLabel('Fictional description (optional)').fill(description)
  await dialog.getByRole('button', { name: 'Submit report' }).click()
  await expect(page).toHaveURL(/\/incidents\/[0-9a-f-]{36}$/)
  return new URL(page.url()).pathname.split('/').at(-1) ?? ''
}

test('V2-M02-C: empty and unsent cohorts render — (No attempts yet) and explain Unavailable response time', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await startSession(page, '801')

  await page.goto('/analytics')
  const metrics = page.getByRole('region', { name: 'Filtered cohort metrics' })
  await expect(page.getByText('No incidents in the selected cohort')).toBeVisible()
  await expect(metrics).toContainText('—')
  await expect(metrics).toContainText('No attempts yet')
  await expect(metrics).not.toContainText('100%')
  await expect(metrics).toContainText('Unavailable')
  await expect(metrics).toContainText('No incidents in this cohort yet.')
  await expect(metrics).toContainText('No notifications yet')
  const emptyBottom = await metrics.evaluate((el) => el.getBoundingClientRect().bottom)
  expect(emptyBottom).toBeLessThanOrEqual(768)
  await assertAxe(page)

  if (shouldCapture()) {
    await page.screenshot({
      path: `${EVIDENCE_DIR}/01-analytics-empty-1366.png`,
      fullPage: false,
    })
  }

  // Add one unsent incident: zero-attempt rate must STILL show — / No attempts yet, never 100%.
  await reportHospitalMedical(page, 'Lobby waiting')
  await page.goto('/analytics')
  await expect(metrics).toContainText('Total incidents1')
  await expect(metrics).toContainText('—')
  await expect(metrics).toContainText('No attempts yet')
  await expect(metrics).not.toContainText('100%')
  await expect(metrics).toContainText(
    'Starts once units are marked responding (1 not responding yet).',
  )
  await assertAxe(page)
})

test('V2-M02-C: two identical Hospital incidents stay attributable across CSV and HTML exports with isolation & injection escaping', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const ctxA = await browser.newContext({
    baseURL,
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
  })
  const pageA = await ctxA.newPage()

  try {
    await startSession(pageA, '802')

    const inc1 = await reportHospitalMedical(pageA, 'North hall')
    await pageA.getByRole('button', { name: 'Send emergency notifications' }).click()
    await pageA.getByRole('button', { name: 'Acknowledge Hospital' }).click()
    await pageA.getByRole('button', { name: 'Acknowledge Rescue' }).click()
    await expect(pageA.locator('.incident-controls')).toContainText('DISPATCHING')

    const inc2 = await reportHospitalMedical(pageA, 'South hall')
    await pageA.getByRole('button', { name: 'Send emergency notifications' }).click()
    await pageA.getByRole('button', { name: 'Acknowledge Hospital' }).click()
    await pageA.getByRole('button', { name: 'Acknowledge Rescue' }).click()
    await expect(pageA.locator('.incident-controls')).toContainText('DISPATCHING')

    // Verify S6.4 metric truth on /analytics
    await pageA.goto('/analytics')
    const metrics = pageA.getByRole('region', { name: 'Filtered cohort metrics' })
    await expect(metrics).toContainText('Total incidents2')
    await expect(metrics).toContainText('100%')
    await expect(metrics).toContainText('4 delivered / 4 attempts (0 failed)')
    await expect(metrics).toContainText(
      'Replies received: 4 · Messages delivered: 4 (0 awaiting reply) · Pending: 0 · Unreachable: 0 · Blocked: 0',
    )
    await expect(metrics).toContainText('Unavailable')
    await expect(metrics).toContainText(
      'Starts once units are marked responding (2 not responding yet).',
    )
    const popBottom = await metrics.evaluate((el) => el.getBoundingClientRect().bottom)
    expect(popBottom).toBeLessThanOrEqual(768)
    await assertAxe(pageA)

    if (shouldCapture()) {
      await pageA.screenshot({
        path: `${EVIDENCE_DIR}/02-analytics-two-incidents-1366.png`,
        fullPage: false,
      })
    }

    const csvPromise = pageA.waitForEvent('download')
    await pageA.getByRole('button', { name: 'Download analytics CSV' }).click()
    const csvDownload = await csvPromise
    expect(csvDownload.suggestedFilename()).toBe('rescuenet-analytics.csv')
    const csvText = await readDownload(csvDownload)
    expect(csvText).toContain('cohort,delivery_success_rate,100.0%,4 delivered / 4 attempts (0 failed)')
    expect(csvText).toContain('cohort,notifications_delivered_total,4,')
    expect(csvText).toContain('cohort,notifications_replies_received,4,')
    expect(csvText).toContain('cohort,notifications_awaiting_reply,0,')
    const commRows = csvText.split('\r\n').filter((line) => line.startsWith('communication,'))
    expect(commRows).toHaveLength(8)
    expect(commRows.filter((line) => line.includes(`${inc1},${inc1.slice(0, 8)},medical,Hospital,North hall`))).toHaveLength(4)
    expect(commRows.filter((line) => line.includes(`${inc2},${inc2.slice(0, 8)},medical,Hospital,South hall`))).toHaveLength(4)

    await pageA.goto('/command')
    const commandNetwork = pageA.locator('.incident-network-view')
    await expect(commandNetwork.locator('.incident-network-overview button')).toHaveCount(2)
    const htmlPromise = pageA.waitForEvent('download')
    await commandNetwork.getByRole('button', { name: 'Download session report' }).click()
    const htmlDownload = await htmlPromise
    expect(htmlDownload.suggestedFilename()).toBe('rescuenet-session-report.html')
    const htmlText = await readDownload(htmlDownload)
    expect(htmlText).toContain('<th>Incident</th><th>Location</th><th>Direction</th>')
    expect(htmlText.match(new RegExp(`data-incident-id="${inc1}"`, 'g'))).toHaveLength(4)
    expect(htmlText.match(new RegExp(`data-incident-id="${inc2}"`, 'g'))).toHaveLength(4)
    expect(htmlText).toContain('<td>Hospital (North hall)</td>')
    expect(htmlText).toContain('<td>Hospital (South hall)</td>')

    if (shouldCapture()) {
      await csvDownload.saveAs(`${EVIDENCE_DIR}/two-incidents-analytics.csv`)
      await htmlDownload.saveAs(`${EVIDENCE_DIR}/two-incidents-session-report.html`)
    }

    // Session B: verify cross-session export isolation + CSV formula & HTML XSS escaping
    const ctxB = await browser.newContext({
      baseURL,
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'reduce',
    })
    const pageB = await ctxB.newPage()
    try {
      await startSession(pageB, '803')
      const payload = "=cmd|' /C calc'!A0 <script>alert(1)</script>"
      const incB = await reportHospitalMedical(pageB, payload)
      await pageB.getByRole('button', { name: 'Send emergency notifications' }).click()
      await pageB.getByRole('button', { name: 'Acknowledge Hospital' }).click()

      await pageB.goto('/analytics')
      await expect(pageB.getByRole('region', { name: 'Filtered cohort metrics' })).toContainText(
        'Total incidents1',
      )
      const csvBPromise = pageB.waitForEvent('download')
      await pageB.getByRole('button', { name: 'Download analytics CSV' }).click()
      const csvB = await readDownload(await csvBPromise)
      expect(csvB).toContain(incB)
      expect(csvB).toContain("'=cmd|' /C calc'!A0 <script>alert(1)</script>")
      expect(csvB).not.toContain(inc1)
      expect(csvB).not.toContain(inc2)
      expect(csvB).not.toContain('North hall')
      expect(csvB).not.toContain('South hall')

      await pageB.goto('/command')
      const htmlBPromise = pageB.waitForEvent('download')
      await pageB
        .locator('.incident-network-view')
        .getByRole('button', { name: 'Download session report' })
        .click()
      const htmlB = await readDownload(await htmlBPromise)
      expect(htmlB).toContain(`data-incident-id="${incB}"`)
      expect(htmlB).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
      expect(htmlB).not.toContain('<script>alert(1)</script>')
      expect(htmlB).not.toContain(inc1)
      expect(htmlB).not.toContain(inc2)
      expect(htmlB).not.toContain('North hall')
      expect(htmlB).not.toContain('South hall')
    } finally {
      await ctxB.close()
    }
  } finally {
    await ctxA.close()
  }
})
