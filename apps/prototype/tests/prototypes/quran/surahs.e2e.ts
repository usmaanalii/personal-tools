import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'

test('shows chapter links in Find while the reader stays on page 1', async ({
  page,
}) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary-tracker/?page=1')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')

  await page.getByRole('button', { name: 'Find', exact: true }).press('Enter')

  const find = page.getByRole('dialog', { name: 'Find' })
  await expect(find.getByRole('link', { name: /Al-Baqarah/ })).toBeVisible({
    timeout: 3000,
  })
  await expect(page).toHaveURL(/quran-vocabulary-tracker\/\?page=1/)
})

test('keeps the chapter query when switching between Browse and Search', async ({
  page,
}) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary-tracker/?page=1')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Find', exact: true }).press('Enter')
  const find = page.getByRole('dialog', { name: 'Find' })
  const chapterSearch = find.getByRole('searchbox', { name: 'Search chapters' })
  await chapterSearch.fill('baqarah')

  await find
    .getByRole('button', { name: 'Search Quran tab' })
    .click({ timeout: 3000 })
  await expect(
    find.getByRole('textbox', { name: 'Search the Quran' }),
  ).toBeFocused()
  await find.getByRole('button', { name: 'Surahs', exact: true }).click()

  await expect(chapterSearch).toHaveValue('baqarah')
})

test('shows the chapter list on direct entry and reload', async ({ page }) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary-tracker/surahs/')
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
  await page.goto('quran-vocabulary-tracker/surahs/')
  await page.getByRole('link', { name: /Al-Baqarah/ }).click()
  await expect(page.getByRole('region', { name: 'Page 2' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('link', { name: /Al-Baqarah/ })).toBeVisible()
})

test('explains and marks a chapter beginning in the middle of a page', async ({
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
  await page.goto('quran-vocabulary-tracker/surahs/')

  await page.getByRole('link', { name: /Al-Falaq/ }).click()

  const mushaf = page.getByRole('region', { name: 'Page 604' })
  await expect(
    page.getByText('The highlighted word marks the start of the chapter.'),
  ).toBeVisible()
  await expect(
    mushaf.getByRole('button', { name: 'قُلۡ', pressed: true }),
  ).toBeVisible()
})

test('opens a chapter by keyboard at 320px with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.goto('quran-vocabulary-tracker/surahs/')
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
  await expect(page.getByRole('region', { name: 'Page 2' })).toBeVisible()
})
