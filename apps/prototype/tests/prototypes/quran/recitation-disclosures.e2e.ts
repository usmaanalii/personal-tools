import { expect, test } from '@playwright/test'
import { buildBookPage } from '@prototype/hifz-revision-planner/test-utils/book-page'
import { mockGoogleSignIn } from './sign-in-fixture'

test('expanding a weekday keeps the date and count aligned with the book', async ({
  page,
  baseURL,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 })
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
