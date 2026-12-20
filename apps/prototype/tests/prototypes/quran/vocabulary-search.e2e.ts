import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('opens and refreshes the Quran search address', async ({ page }) => {
  const response = await page.goto('quran-vocabulary/search/')

  expect(response?.status()).toBe(200)
  await expect(
    page.getByRole('heading', { name: 'Search Quran' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Search Quran' }),
  ).toBeVisible()
})

test('opens a search result on its Mushaf page using the keyboard', async ({
  page,
}) => {
  await page.route('**/v2/chapters', (route) =>
    route.fulfill({
      json: {
        chapters: [
          {
            id: 1,
            name: 'Al-Fatihah',
            arabic: 'الفاتحة',
            meaning: 'The Opening',
            verses: 7,
            place: 'Meccan',
          },
        ],
      },
    }),
  )
  await page.route('**/v2/search?*', (route) =>
    route.fulfill({
      json: {
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 1,
            chapterName: 'Al-Fatihah',
            arabic: 'بِسْمِ اللَّهِ',
            translation: 'In the name of God',
            translationName: 'Translation',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      },
    }),
  )
  await page.goto('quran-vocabulary/search/')
  const input = page.getByRole('textbox', { name: 'Search the Quran' })
  await input.fill('رحمة')
  await expect(input).toHaveCSS('direction', 'rtl')
  await input.fill('mercy')
  await page.getByRole('button', { name: 'Search Quran' }).click()
  const result = page.getByRole('link', { name: /Al-Fatihah 1:1/ })
  await expect(result).toBeVisible()
  await page.reload()
  await expect(input).toHaveValue('mercy')
  await expect(result).toBeVisible()
  await expect(result.locator('[lang="ar"]')).toHaveAttribute('dir', 'rtl')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await result.focus()

  await page.keyboard.press('Enter')

  await expect(
    page.getByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
  await expect(page.getByText('Search result: 1:1')).toBeVisible()
})

test('has no axe violations and fits the viewport with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('quran-vocabulary/search/')
  await expect(
    page.getByRole('textbox', { name: 'Search the Quran' }),
  ).toBeVisible()

  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('returns focus to the search heading when chapter loading is retried', async ({
  page,
}) => {
  await page.route('**/v2/chapters', (route) =>
    route.fulfill({
      json: {
        chapters: [
          {
            id: 1,
            name: 'Al-Fatihah',
            arabic: 'الفاتحة',
            meaning: 'The Opening',
            verses: 7,
            place: 'Meccan',
          },
        ],
      },
    }),
  )
  await page.route(
    '**/v2/chapters',
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  )
  await page.goto('quran-vocabulary/search/')
  const retry = page.getByRole('button', { name: 'Retry chapters' })
  await retry.focus()

  await page.keyboard.press('Enter')

  await expect(
    page.getByRole('heading', { name: 'Search Quran' }),
  ).toBeFocused()
})
