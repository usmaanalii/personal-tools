import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { buildBookPage } from '@prototype/hifz-revision-planner/test-utils/book-page'
import { mockGoogleSignIn } from './sign-in-fixture'
import { expectNextOnLeft, getMushafWords } from '../../reading-navigation'
import page291 from '../../../public/qul-1405h/p291.json'

const bookHeaders = {
  'Content-Range': '0-0/1',
  'Access-Control-Expose-Headers': 'Content-Range',
}

async function openSignedInBook(page: Page) {
  await page.goto('./hifz-revision-planner/')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
}

test('cycle simulation advances only page 297 to 14 January and resets without accessing the signed-in ledger', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'cycle-fixture',
  )

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).waitFor()

  const requests: string[] = []
  await page.route('**/rest/v1/prototype_hifz_*', (route) => {
    requests.push(route.request().method())

    return route.abort()
  })

  await page.goto('./hifz-revision-planner/?simulate=cycle')

  const waiting = page.getByRole('button', {
    name: /Page (297|301).*1–9.*Enters Wed 30 Dec/,
  })
  const archive = page.getByRole('region', { name: 'Graduated' })

  await expect(waiting).toHaveCount(2)
  await waiting.first().click()
  await expect(page.getByRole('dialog')).toContainText('Page 297')
  await page.getByRole('button', { name: 'Close page details' }).click()
  await page.getByRole('button', { name: 'Wed 30 Dec', exact: true }).click()

  await expect(waiting).toHaveCount(0)
  await expect(page.getByText('Next cycle · Sat 9 Jan')).toBeVisible()
  await expect(
    archive.getByText('Graduated · Wednesday 30 December 2026'),
  ).toHaveCount(2)

  const revisions = [
    { number: 297, date: 'Mon 4 Jan' },
    { number: 301, date: 'Wed 6 Jan' },
  ]

  for (const { number, date } of revisions) {
    const entry = archive.getByRole('article', {
      name: new RegExp(`Page ${number}`),
    })

    await expect(entry.getByText(`Next revision · ${date}`)).toBeVisible()

    await entry.getByRole('button', { name: 'Mistake history' }).click()
    await expect(page.getByRole('dialog')).toContainText(`Page ${number}`)
    await page.keyboard.press('Escape')
  }

  await page.getByRole('button', { name: 'Mon 4 Jan', exact: true }).click()
  const reading = page.getByRole('form', {
    name: /Page 297.*scheduled 2027-01-04/,
  })

  await reading.getByRole('button', { name: 'Add screenshot' }).click()
  await reading.getByRole('button', { name: 'Use sample screenshot' }).click()
  await reading.getByRole('button', { name: /Complete Page 297/ }).click()

  await expect(reading).toHaveCount(0)
  await expect(
    archive.getByRole('article', { name: /Page 297/ }),
  ).toContainText('Next revision · Thu 14 Jan')
  await expect(
    archive.getByRole('article', { name: /Page 301/ }),
  ).toContainText('Next revision · Wed 6 Jan')

  await page.getByRole('button', { name: 'Reset simulation' }).click()

  await expect(reading).toBeVisible()

  await page.getByRole('button', { name: 'Tue 29 Dec' }).click()

  await expect(waiting).toHaveCount(2)
  await expect(archive).toHaveCount(0)
  expect(requests).toEqual([])
})

test('simulation reviews a sample screenshot and logs a repetition without accessing the signed-in ledger', async ({
  page,
  baseURL,
}) => {
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'simulation-fixture',
  )
  const requests: string[] = []
  await page.route('**/rest/v1/prototype_hifz_*', (route) => {
    requests.push(route.request().method())

    return route.fulfill({ headers: bookHeaders, json: [buildBookPage()] })
  })
  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).waitFor()
  const initial = requests.length

  await page.goto('./hifz-revision-planner/?simulate=291')
  await expect(page.getByRole('heading', { name: 'Simulation' })).toBeVisible()
  await page.getByRole('button', { name: 'Add screenshot' }).click()
  await page.getByRole('button', { name: 'Use sample screenshot' }).click()

  await expect(page.getByText('Count 3 · Score 3')).toBeVisible()
  await expect(page.getByText(/Page number unclear/)).toHaveCount(0)
  await page.getByRole('button', { name: /Full aayah 90/ }).click()
  await expect(page.getByText('وَقَالُواْ')).toBeVisible()
  await page.getByRole('button', { name: /Complete Page 291/ }).click()
  await page.getByRole('button', { name: 'Preview passage 17:89–96' }).click()
  const preview = page.getByRole('dialog')
  await preview.getByRole('button', { name: /Log repetition/ }).click()
  await expect(preview.getByText(/1 of 3 repetitions/)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Reset simulation' }).click()

  await expect(
    page.getByRole('button', { name: 'Add screenshot' }),
  ).toBeVisible()
  expect(requests.length).toBe(initial)

  await page.getByRole('link', { name: 'Exit simulation' }).click()
  await expect(page.getByRole('button', { name: 'New page' })).toBeVisible()
})

test('opens the page field directly after signing in to enrol a page', async ({
  page,
  baseURL,
}) => {
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'book-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Page' })).toBeVisible()
  await expect(page.getByLabel('Mushaf source')).toHaveCount(0)
})

test('fits the printed passage in both orientations and restores the scrolled form on Escape', async ({
  page,
  baseURL,
}) => {
  const portrait = { width: 390, height: 600 }
  await page.setViewportSize(portrait)
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'preview-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).click()
  await page.getByLabel('Page', { exact: true }).fill('291')
  await page.getByLabel('Last aayah').fill('17:97')
  const trigger = page.getByRole('button', { name: /Preview passage/ })
  await page
    .getByRole('button', { name: 'Start today' })
    .scrollIntoViewIfNeeded()
  await trigger.focus()
  await page.evaluate(() => document.fonts.ready)
  const position = await page.evaluate(() => window.scrollY)
  expect(position).toBeGreaterThan(0)

  await trigger.press('Enter')
  const preview = page.getByRole('dialog')
  await expect(
    preview.getByRole('region', { name: 'Page 291' }),
  ).toBeInViewport({ ratio: 1 })

  const highlighted = preview.locator('[data-highlighted=true]').first()
  await expect(highlighted).toHaveCSS('color', 'rgb(18, 38, 69)')
  await expect(highlighted).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(
    preview
      .locator('[data-centered]')
      .filter({ has: page.locator('[data-highlighted=true]') })
      .first(),
  ).toHaveCSS('background-image', /linear-gradient/)

  await page.setViewportSize({ width: 600, height: 390 })
  const next = preview.getByRole('button', { name: 'Next page' })
  await expectNextOnLeft(
    next,
    preview.getByRole('button', { name: 'Previous page' }),
  )
  await next.click()
  await expect(
    preview.getByRole('region', { name: 'Page 292' }),
  ).toBeInViewport({ ratio: 1 })
  await page.setViewportSize(portrait)
  await page.keyboard.press('Escape')

  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(position)
})

test('places stage 1–1 under 1 November for a 25 October start', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-10-25T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'book-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: bookHeaders,
      json: [buildBookPage({ start_date: '2026-10-25' })],
    }),
  )

  await openSignedInBook(page)
  await page.getByText('This week', { exact: true }).click()
  await page.getByRole('button', { name: 'Next week' }).click()

  const header = page.getByRole('columnheader', { name: '1 Nov' })
  const stage = page.getByRole('cell', { name: '1–1 begins · Rest' })
  await stage.scrollIntoViewIfNeeded()

  await expect(stage).toHaveJSProperty(
    'cellIndex',
    await header.evaluate((cell: HTMLTableCellElement) => cell.cellIndex),
  )
  await expect(stage).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Page 2' })).toBeInViewport()
})

test('shows the 22 December completion in both views after reloading in Tokyo', async ({
  page,
  baseURL,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 })

  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setTimezoneOverride', {
    timezoneId: 'America/Los_Angeles',
  })

  await page.clock.setFixedTime(new Date('2026-12-23T02:00:00Z'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'recitation-fixture',
  )

  const completions: unknown[] = []
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: bookHeaders,
      json: [{ ...buildBookPage(), completions }],
    }),
  )

  await page.route('**/rest/v1/prototype_hifz_completions', (route) => {
    completions.push(route.request().postDataJSON())

    return route.fulfill({ status: 201 })
  })

  await openSignedInBook(page)

  const monday = page.getByRole('form', { name: /scheduled 2026-12-21/ })
  await expect(monday).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  )

  await page.getByText('This week', { exact: true }).click()
  const calendar = page.getByRole('region', { name: 'Weekly calendar' })
  const row = calendar.getByRole('button', { name: 'Page 2', pressed: true })
  const header = calendar.getByRole('columnheader', { name: '21 Dec' })
  const column = await header.evaluate(
    (cell: HTMLTableCellElement) => cell.cellIndex,
  )

  await expect(
    calendar.getByRole('cell', { name: 'Overdue' }),
  ).toHaveJSProperty('cellIndex', column)
  await expect(
    calendar.getByRole('columnheader', { name: '22 Dec' }),
  ).toHaveAttribute('aria-current', 'date')
  await expect(
    calendar.getByRole('cell', { name: 'Due today' }),
  ).toHaveJSProperty('cellIndex', column + 1)

  const audit = await new AxeBuilder({ page }).include('main').analyze()

  expect(audit.violations).toEqual([])

  await monday.getByRole('spinbutton').press('Tab')
  await expect(monday.getByRole('button', { name: /Complete/ })).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(row).toBeFocused()
  await expect(row).toBeInViewport()

  const completed = calendar.getByRole('cell', { name: /Completed/ })
  await expect(completed).toHaveJSProperty('cellIndex', column)

  await device.send('Emulation.setTimezoneOverride', {
    timezoneId: 'Asia/Tokyo',
  })

  await page.reload()
  await page.getByText('This week', { exact: true }).click()

  await expect(
    calendar.getByRole('columnheader', { name: '23 Dec' }),
  ).toHaveAttribute('aria-current', 'date')
  await expect(completed).toHaveJSProperty('cellIndex', column)
  await expect(completed).toHaveText(/22 Dec/)

  await page
    .getByRole('button', { name: /All pages.*Progression/ })
    .press('Enter')
  await page.getByText('All stages').press('Enter')

  if (!isMobile) await page.setViewportSize({ width: 667, height: 375 })

  const ledger = page.getByRole('region', { name: 'Stage columns' })
  const label = ledger.getByRole('button', { name: 'Page 2', exact: true })
  const before = await label.boundingBox()
  const stageAudit = await new AxeBuilder({ page }).include('main').analyze()

  expect(stageAudit.violations.map(({ id }) => id)).toEqual([])

  const last = ledger.getByRole('button', { name: /Page 2, 1–9,/ })
  await label.focus()

  for (const stage of await ledger.getByRole('cell').all()) {
    await page.keyboard.press('Tab')

    await expect(stage.getByRole('button')).toBeFocused()
    await expect(stage.getByRole('button')).toBeInViewport({ ratio: 1 })
  }

  const position = await ledger.evaluate((element) => element.scrollLeft)
  expect(position).toBeGreaterThan(0)

  await page.keyboard.press('Enter')

  const details = page.getByRole('dialog')

  await expect(
    details.getByRole('row', { name: /21 Dec.*Completed.*22 Dec/ }),
  ).toBeVisible()

  await page.keyboard.press('Tab')

  await expect(
    details.getByRole('button', { name: 'Close page details' }),
  ).toBeFocused()

  await page.keyboard.press('Escape')

  await expect(last).toBeFocused()
  await expect(last).toBeInViewport({ ratio: 1 })
  await expect(label).toBeInViewport()
  expect((await label.boundingBox())?.x).toBe(before?.x)
  expect(await ledger.evaluate((element) => element.scrollLeft)).toBe(position)
})

test('returns focus and scroll position to the passage after scrolling through mistake history', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'history-fixture',
  )
  const passage = buildBookPage({
    completions: [21, 22, 23, 24, 25].map((day) => ({
      scheduled_date: `2026-12-${day}`,
      completed_date: `2026-12-${day}`,
      mistakes: 1,
      marks: [{ ref: '2:2:1', kind: 'Peek', history: 'Yellow' }],
    })),
  })

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [passage] }),
  )

  await openSignedInBook(page)
  await page.getByText('This week', { exact: true }).click()
  const trigger = page.getByRole('button', { name: 'Mistake history' })
  await trigger.focus()
  await page.evaluate(() => document.fonts.ready)
  const position = await page.evaluate(() => window.scrollY)
  expect(position).toBeGreaterThan(0)

  await trigger.press('Enter')
  const history = page.getByRole('dialog', { name: 'Mistake history' })
  await history
    .getByText('Scheduled Monday 21 December 2026')
    .scrollIntoViewIfNeeded()

  expect(await history.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  expect(
    await history.evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBe(0)
  expect(
    (await new AxeBuilder({ page }).include('[role="dialog"]').analyze())
      .violations,
  ).toEqual([])

  await page.keyboard.press('Escape')

  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(position)
})

test('hides the manual count when the word editor opens in the built ledger', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'marks-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  const count = page.getByLabel(/Mistakes for/)
  await expect(count).toBeVisible()

  await page.getByRole('button', { name: 'Mark words' }).click()

  await expect(
    page.getByRole('textbox', { name: 'Word reference' }),
  ).toBeFocused()
  await expect(count).toBeHidden()
})

test('keeps a local screenshot visible at the last mark and clears it on cancel or navigation', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'marks-fixture',
  )
  const passage = buildBookPage({
    edition: 'qul-1405h',
    page: 291,
    first_aayah: [17, 90],
    last_aayah: [17, 95],
  })

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [passage] }),
  )

  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=291')
  const sheet = page.getByRole('region', { name: 'Page 291' })
  const words = getMushafWords(sheet)
  const refs = page291.lines.flatMap((line) =>
    line.tokens.map((token) => token.ref).filter(Boolean),
  )

  await expect(words).toHaveCount(refs.length)
  await words.evaluateAll((elements, refs) => {
    const colours = new Map([
      ['17:90:1', '#d51932'],
      ['17:91:4', '#875029'],
      ['17:92:2', '#d51932'],
      ['17:92:3', '#d51932'],
      ['17:92:8', '#875029'],
      ['17:93:2', '#d51932'],
      ['17:93:16', '#d51932'],
      ['17:94:7', '#875029'],
      ['17:95:5', '#d51932'],
    ])

    elements.forEach((element, index) => {
      const colour = colours.get(refs[index] ?? '') ?? 'black'

      element.setAttribute('style', `color:${colour}`)
    })
  }, refs)

  const pageNumber = page.getByText('291', { exact: true })
  await expect(pageNumber).toBeVisible()

  const buffer = await sheet.screenshot({
    mask: [pageNumber],
    maskColor: 'white',
  })

  if (viewport) await page.setViewportSize(viewport)

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'Add screenshot' }).click()
  const file = { name: 'synthetic.png', mimeType: 'image/png', buffer }
  const picker = page.getByLabel('Screenshot', { exact: true })
  await picker.setInputFiles(file)

  await expect(page.getByText(/Page number unclear/)).toBeVisible()
  await page.getByRole('button', { name: 'Use page 291' }).click()
  await expect(page.getByText('Count 8 · Score 8')).toBeVisible()
  await page.getByText('Edit mark 17:92:8').click()
  await expect(page.getByLabel('Mark 17:92:8', { exact: true })).toHaveValue(
    'Peek',
  )
  await expect(
    page.getByRole('button', { name: /Full aayah 92.*Peek/ }),
  ).toBeVisible()
  const preview = page.getByRole('img', { name: 'Screenshot preview' })
  await page.getByText('Edit mark 17:95:5').click()
  const last = page.getByLabel('Mark 17:95:5', { exact: true })
  await last.focus()

  await expect(last).toBeInViewport()
  await expect(preview).toBeInViewport()
  const imagePanel = page.getByRole('region', { name: 'Scroll screenshot' })
  await expect(imagePanel).toBeInViewport()
  await imagePanel.press('End')

  await expect
    .poll(() => imagePanel.evaluate((panel) => panel.scrollTop))
    .toBeGreaterThan(0)
  await expect(last).toBeInViewport()
  const audit = await new AxeBuilder({ page }).include('main').analyze()

  expect(audit.violations).toEqual([])
  await page.getByRole('button', { name: 'Cancel review' }).click()

  await expect(preview).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Add screenshot' }),
  ).toBeFocused()

  await page.getByRole('button', { name: 'Add screenshot' }).click()
  await picker.setInputFiles(file)
  await expect(preview).toBeVisible()
  await picker.setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('broken'),
  })

  await expect(page.getByText(/Cannot read this image/)).toBeVisible()
  await expect(preview).toHaveCount(0)

  await picker.setInputFiles(file)
  await expect(preview).toBeVisible()
  await page.getByRole('button', { name: /All pages.*Progression/ }).click()
  await page.getByRole('button', { name: 'Today', exact: true }).click()

  await expect(preview).toHaveCount(0)
})

test('rejects a mismatched screenshot, sends only the manual reading and clears the image on a failed save', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'marks-fixture',
  )
  const passage = buildBookPage({ edition: 'qul-1405h' })
  const submissions: unknown[] = []

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [passage] }),
  )
  await page.route('**/rest/v1/prototype_hifz_completions', (route) => {
    submissions.push(route.request().postDataJSON())

    return route.fulfill({ status: 503 })
  })

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'Add screenshot' }).click()
  const screenshot = page.getByLabel('Screenshot', { exact: true })
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 590
    canvas.height = 1280
    const context = canvas.getContext('2d')

    if (!context) throw new Error('Missing canvas')

    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = 'black'
    context.font = '20px Arial'
    context.fillText('604', 32, 1176)

    return canvas.toDataURL().split(',')[1] ?? ''
  })

  await screenshot.setInputFiles({
    name: 'wrong.png',
    mimeType: 'image/png',
    buffer: Buffer.from(encoded, 'base64'),
  })

  await expect(
    page.getByText(/Screenshot shows page 604.*Choose page 2/),
  ).toBeVisible()
  const preview = page.getByRole('img', { name: 'Screenshot preview' })
  await expect(preview).toBeVisible()

  await page.getByText('Can’t use a screenshot?').click()
  await page.getByText('Mark words').click()
  await page.getByLabel('Word reference').fill('2:2:1')
  await page.getByRole('button', { name: 'Add mark' }).click()

  expect(submissions).toEqual([])

  await page.getByRole('button', { name: /Complete/ }).click()

  await expect(page.getByRole('button', { name: /Retry save/ })).toBeVisible()
  await expect(page.getByText('Count 1 · Score 1')).toBeVisible()
  await expect(preview).toHaveCount(0)
  expect(submissions).toEqual([
    {
      edition: passage.edition,
      page: passage.page,
      first_aayah: passage.first_aayah,
      last_aayah: passage.last_aayah,
      start_date: passage.start_date,
      scheduled_date: '2026-12-21',
      completed_date: '2026-12-21',
      user_id: expect.any(String),
      mistakes: 1,
      marks: [{ ref: '2:2:1', kind: 'Mistake' }],
    },
  ])
})
