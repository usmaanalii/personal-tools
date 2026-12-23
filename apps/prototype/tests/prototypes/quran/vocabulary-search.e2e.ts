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

test('returns from Find to the word panel on cancel', async ({ page }) => {
  await page.goto('quran-vocabulary/?page=1')
  const word = page.getByRole('button', { name: 'بِسۡمِ' })
  await word.click()
  const details = page.getByRole('dialog', { name: 'Word meaning' })
  const search = details.getByRole('button', { name: 'Search Quran' })

  await search.click({ timeout: 3000 })
  const find = page.getByRole('dialog', { name: 'Find' })
  await expect(
    find.getByRole('textbox', { name: 'Search the Quran' }),
  ).toBeFocused()
  await find
    .getByRole('button', { name: 'Back to reading, close Find' })
    .click()

  await expect(
    details.getByText('In (the) name', { exact: true }),
  ).toBeVisible()
  await expect(search).toBeFocused()
})

test('returns to the reader search button on cancelling Find', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=19')
  await page
    .getByRole('button', { name: 'Show controls' })
    .click({ position: { x: 5, y: 5 } })
  const search = page.getByRole('button', { name: 'Find', exact: true })

  await search.press('Enter')
  await page
    .getByRole('button', { name: 'Back to reading, close Find' })
    .click({ timeout: 3000 })

  await expect(
    page.getByRole('region', { name: 'Mushaf page 19' }),
  ).toBeVisible()
  await expect(search).toBeFocused()
})

test('returns to the same Find results after opening an aayah', async ({
  page,
}) => {
  await page.route('**/v3/chapters', (route) =>
    route.fulfill({
      json: {
        items: [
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
  await page.route('**/v3/search?*', (route) => {
    const query = new URL(route.request().url()).searchParams.get('query')
    if (query !== 'mercy') return route.fulfill({ status: 400 })

    return route.fulfill({
      json: {
        status: 'ready',
        items: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fatihah',
            arabic: 'ٱلرَّحۡمَٰنِ',
            translation: 'The Most Merciful',
            translationName: 'Translation',
          },
        ],
        nextCursor: null,
        coverage: 'complete',
      },
    })
  })
  await page.goto('quran-vocabulary/?page=1')
  await page
    .getByRole('button', { name: 'Show controls' })
    .click({ position: { x: 5, y: 5 } })
  await page.getByRole('button', { name: 'Find', exact: true }).click()
  const find = page.getByRole('dialog', { name: 'Find' })
  await find.getByRole('button', { name: 'Search Quran tab' }).click()
  const input = find.getByRole('textbox', { name: 'Search the Quran' })
  await input.fill('mercy')
  await find.getByRole('button', { name: 'Search Quran', exact: true }).click()

  await find.getByText('Open aayah', { exact: true }).click({ timeout: 3000 })
  await expect(
    page.getByRole('img', { name: 'Search result: 1:3' }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Back to results' })
    .click({ timeout: 3000 })

  await expect(input).toHaveValue('mercy')
  await expect(
    find.getByText('The Most Merciful', { exact: true }),
  ).toBeVisible()
  await expect(
    find.getByRole('button', { name: /Al-Fatihah 1:3/ }),
  ).toBeFocused()
})

test('fits Find inside a shortened visual viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('quran-vocabulary/?page=1')
  const visibleHeight = 220
  await page.evaluate((height) => {
    const viewport = window.visualViewport
    if (!viewport) throw new Error('Visual viewport unavailable')

    Object.defineProperty(viewport, 'height', { value: height })
  }, visibleHeight)
  await page.getByRole('button', { name: 'بِسۡمِ' }).click()

  await page.getByRole('button', { name: 'Search Quran' }).click()

  const find = page.getByRole('dialog', { name: 'Find' })
  await expect(
    find.getByRole('textbox', { name: 'Search the Quran' }),
  ).toBeFocused()
  const bounds = await find.boundingBox()

  if (!bounds) throw new Error('Find did not open')

  expect(bounds.y + bounds.height).toBeLessThanOrEqual(visibleHeight)
})

test('reveals the start of a deep-linked aayah in short landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 })

  await page.goto('quran-vocabulary/?page=19&ayah=2%3A126')

  const mushaf = page.getByRole('region', { name: 'Mushaf page 19' })
  await expect(
    mushaf.getByRole('button', { name: 'وَإِذۡ', exact: true }).last(),
  ).toBeInViewport({ ratio: 1 })
})

test('opens a search result on its Mushaf page using the keyboard', async ({
  page,
}) => {
  await page.route('**/v3/chapters', (route) =>
    route.fulfill({
      json: {
        items: [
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
  await page.route('**/v3/search?*', (route) =>
    route.fulfill({
      json: {
        status: 'ready',
        items: [
          {
            chapter: 1,
            verse: 1,
            chapterName: 'Al-Fatihah',
            arabic: 'بِسْمِ اللَّهِ',
            translation: 'In the name of God',
            translationName: 'Translation',
          },
        ],
        nextCursor: null,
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
  await page.route('**/v3/chapters', (route) =>
    route.fulfill({
      json: {
        items: [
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
    '**/v3/chapters',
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
