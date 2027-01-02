import { expect, test } from '@playwright/test'
import { buildBookPage } from '@prototype/hifz-revision-planner/test-utils/book-page'
import { mockGoogleSignIn } from './sign-in-fixture'

test.beforeEach(async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'disclosure-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: {
        'Content-Range': '0-0/1',
        'Access-Control-Expose-Headers': 'Content-Range',
      },
      json: [buildBookPage()],
    }),
  )
  await page.goto('./hifz-revision-planner/')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
})

test('the Arabic aayah stays in place while scrolling to the end of an expanded tafsir', async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 695 })
  await page.route('**/auth/v1/user', (route) =>
    route.fulfill({
      json: {
        id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
        user_metadata: { reading_word_sources: { tafsir: '14' } },
      },
    }),
  )

  await page.route('**/quran-com-content-explorer/study?*', (route) =>
    route.fulfill({
      json: {
        ayah: '2:2',
        view: '14',
        path: 'study',
        environment: 'production',
        items: [
          {
            id: '14',
            title: 'ابن كثير',
            lang: 'ar',
            text: 'نص عربي تجريبي '.repeat(150),
          },
        ],
      },
    }),
  )

  const preview = page.getByRole('button', { name: /Preview page 2,/ })
  await expect(preview).toBeVisible()
  await page.reload()
  await preview.click()
  await page.getByRole('button', { name: /View on page/ }).click()
  await page.getByRole('button', { name: 'Aayah 2:2' }).press('Enter')
  const popup = page.getByRole('dialog', { name: 'Aayah 2:2' })
  const aayah = popup.getByText(/^ذَٰلِكَ/)
  const end = popup.getByRole('button', { name: /Show less/ })

  await popup.getByRole('button', { name: /Read more/ }).click()
  await expect(aayah).toBeInViewport({ ratio: 1 })
  const before = await aayah.boundingBox()

  await end.scrollIntoViewIfNeeded()

  await expect(end).toBeInViewport({ ratio: 1 })
  await expect(aayah).toBeInViewport({ ratio: 1 })
  expect(await aayah.boundingBox()).toEqual(before)
})

test('All pages keeps the title, menu and navigation icons aligned with their labels', async ({
  page,
}) => {
  await page.getByRole('button', { name: /All pages.*Progression/ }).click()
  const today = page.getByRole('button', { name: 'Today', exact: true })
  await expect(today).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  const center = (element: Element) => {
    const rect = element.getBoundingClientRect()
    return rect.top + rect.height / 2
  }
  const menu = page.getByRole('button', { name: 'Page menu' })
  expect
    .soft(await menu.evaluate(center))
    .toBeCloseTo(
      await page.getByRole('heading', { level: 1 }).evaluate(center),
      0,
    )
  const newPage = page.getByRole('button', { name: 'New page', exact: true })
  for (const action of [today, newPage]) {
    const offset = await action.evaluate((button) => {
      const svg = button.querySelector('svg')
      if (!svg || !button.lastChild) throw new Error('Missing icon or label')
      const label = document.createRange()
      label.selectNodeContents(button.lastChild)
      const text = label.getBoundingClientRect()
      const icon = svg.getBoundingClientRect()
      return Math.abs(icon.top + icon.height / 2 - (text.top + text.height / 2))
    })
    expect.soft(offset).toBeLessThan(2)
  }
})

test('expanding a weekday keeps the date and count aligned with the book', async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 })
  const week = page.getByText('This week', { exact: true })
  await week.click()
  await page.evaluate(() => document.fonts.ready)
  const date = page.getByText('Wed 23 Dec', { exact: true })
  const row = page.locator('summary').filter({ has: date })
  const count = row.getByText('1 page', { exact: true })
  const left = (element: Element) => element.getBoundingClientRect().left
  const right = (element: Element) => element.getBoundingClientRect().right
  const initial = await count.evaluate(right)
  await row.press('Enter')
  await expect(row).toBeFocused()
  await expect(row.locator('..')).toHaveJSProperty('open', true)
  expect(await date.evaluate(left)).toBe(await week.evaluate(left))
  expect(await count.evaluate(right)).toBe(initial)
  await row.press('Space')
  await expect(row.locator('..')).toHaveJSProperty('open', false)
  expect(await date.evaluate(left)).toBe(await week.evaluate(left))
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  )
})

test('a saved sunrise keeps 21 December current at a simulated 07:30 in London', async ({
  page,
  context,
}) => {
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  const device = await context.newCDPSession(page)
  await device.send('Emulation.setTimezoneOverride', {
    timezoneId: 'Europe/London',
  })
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 51.51, longitude: -0.12 })
  await page.clock.setFixedTime(new Date('2026-12-22T07:30:00Z'))
  await page.reload()
  await page.getByRole('button', { name: /Sunrise settings/ }).click()
  await page.getByRole('button', { name: 'Use location for sunrise' }).click()
  await expect(page.getByText(/Due by Tue 8:04 am/)).toBeVisible()
  await page.reload()
  await page.getByText('This week', { exact: true }).click()
  await page.getByText('Grid view').click()
  const calendar = page.getByRole('region', { name: 'Weekly calendar' })
  await expect(
    calendar.getByRole('columnheader', { name: '21 Dec' }),
  ).toHaveAttribute('aria-current', 'date')
  await expect(calendar.getByRole('cell', { name: 'Overdue' })).toHaveCount(0)
})
