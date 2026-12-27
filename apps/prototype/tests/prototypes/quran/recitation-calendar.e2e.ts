import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { buildBookPage } from '@prototype/quran-hifz/test-utils/book-page'
import { mockGoogleSignIn } from './sign-in-fixture'

const bookHeaders = {
  'Content-Range': '0-0/1',
  'Access-Control-Expose-Headers': 'Content-Range',
}

async function openSignedInBook(page: Page) {
  await page.goto('./quran-hifz/')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
}

test('matches the width of the source and page fields when enrolling a page', async ({
  page,
  baseURL,
}) => {
  await mockGoogleSignIn(page, new URL('quran/', baseURL).href, 'book-fixture')
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).click()
  const source = page.getByRole('combobox', { name: 'Mushaf source' })
  const pageNumber = page.getByRole('spinbutton', { name: 'Page' })

  const width = await pageNumber.evaluate(
    (field) => field.getBoundingClientRect().width,
  )

  expect(
    await source.evaluate((field) => field.getBoundingClientRect().width),
  ).toBe(width)
})

test('places stage 1–1 under 1 November for a 25 October start', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-10-25T12:00:00'))
  await mockGoogleSignIn(page, new URL('quran/', baseURL).href, 'book-fixture')
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: bookHeaders,
      json: [buildBookPage({ start_date: '2026-10-25' })],
    }),
  )

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'Next week' }).click()

  const header = page.getByRole('columnheader', { name: '11-01' })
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
    new URL('quran/', baseURL).href,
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

  const calendar = page.getByRole('region', { name: 'Weekly calendar' })
  const row = calendar.getByRole('button', { name: 'Page 2', pressed: true })
  const header = calendar.getByRole('columnheader', { name: '12-21' })
  const column = await header.evaluate(
    (cell: HTMLTableCellElement) => cell.cellIndex,
  )

  await expect(
    calendar.getByRole('cell', { name: 'Overdue' }),
  ).toHaveJSProperty('cellIndex', column)
  await expect(
    calendar.getByRole('columnheader', { name: '12-22' }),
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

  await expect(
    calendar.getByRole('columnheader', { name: '12-23' }),
  ).toHaveAttribute('aria-current', 'date')
  await expect(completed).toHaveJSProperty('cellIndex', column)
  await expect(completed).toHaveText(/2026-12-22/)

  await page.getByRole('button', { name: 'Progression' }).press('Enter')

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
    details.getByRole('row', { name: /2026-12-21.*Completed.*2026-12-22/ }),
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

test('hides the manual count when the word editor opens in the built ledger', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(page, new URL('quran/', baseURL).href, 'marks-fixture')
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
