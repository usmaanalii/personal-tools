import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { chapters } from '../../../quran/quran-fixtures.test-data'

test('browses chapters without leaving the reader', async ({ page }) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary/?page=1')
  await page
    .getByRole('button', { name: 'Show page controls' })
    .click({ position: { x: 5, y: 5 } })

  await page.getByRole('link', { name: 'Browse chapters' }).press('Enter')

  const find = page.getByRole('dialog', { name: 'Find' })
  await expect(find.getByRole('link', { name: /Al-Baqarah/ })).toBeVisible({
    timeout: 3000,
  })
  await expect(page).toHaveURL(/quran-vocabulary\/\?page=1/)
})

test('keeps the chapter query when switching between Browse and Search', async ({
  page,
}) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary/?page=1')
  await page
    .getByRole('button', { name: 'Show page controls' })
    .click({ position: { x: 5, y: 5 } })
  await page.getByRole('link', { name: 'Browse chapters' }).press('Enter')
  const find = page.getByRole('dialog', { name: 'Find' })
  const chapterSearch = find.getByRole('searchbox', { name: 'Search chapters' })
  await chapterSearch.fill('baqarah')

  await find
    .getByRole('button', { name: 'Search', exact: true })
    .click({ timeout: 3000 })
  await expect(
    find.getByRole('textbox', { name: 'Search the Quran' }),
  ).toBeFocused()
  await find.getByRole('button', { name: 'Browse', exact: true }).click()

  await expect(chapterSearch).toHaveValue('baqarah')
})

test('opens and refreshes the Surah browser', async ({ page }) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary/surahs/')
  await expect(page.getByRole('link', { name: /Al-Fātiḥah/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: /Al-Fātiḥah/ })).toBeVisible()
})

test('opens a chapter and returns to the list with browser Back', async ({
  page,
}) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary/surahs/')
  await page.getByRole('link', { name: /Al-Baqarah/ }).click()
  await expect(
    page.getByRole('region', { name: 'Mushaf page 2' }),
  ).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('link', { name: /Al-Baqarah/ })).toBeVisible()
})

test('explains and marks a chapter beginning in the middle of a Mushaf page', async ({
  page,
}) => {
  const lastChapter = {
    ...chapters[0],
    id: 113,
    name: 'Al-Falaq',
    arabic: 'الفلق',
    meaning: 'The Daybreak',
    verses: 5,
  }
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: [lastChapter] } }),
  )
  await page.goto('quran-vocabulary/surahs/')

  await page.getByRole('link', { name: /Al-Falaq/ }).click()

  const mushaf = page.getByRole('region', { name: 'Mushaf page 604' })
  await expect(
    page.getByText('The highlighted word marks the start of the chapter.'),
  ).toBeVisible()
  await expect(
    mushaf.getByRole('button', { name: 'قُلۡ', pressed: true }),
  ).toBeVisible()
})

test('keeps chapter browsing usable at a narrow viewport with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary/surahs/')
  const search = page.getByRole('searchbox', { name: 'Search chapters' })
  await search.focus()
  await page.keyboard.type('baqarah')

  await expect(page.getByRole('link', { name: /Al-Baqarah/ })).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: /Al-Baqarah/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('region', { name: 'Mushaf page 2' }),
  ).toBeVisible()
})
