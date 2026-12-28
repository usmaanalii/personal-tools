import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  mockQuranContent,
  versePagePattern,
  getVersePageChapter,
  fulfillVersePage,
} from './content-fixture'

test('keeps the next set of search results focused below the reader controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 812, height: 375 })
  await mockQuranContent(page)
  await page.route('**/functions/v1/quran-reader/v3/search?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    const secondPage = params.get('cursor') === '2'
    const items = Array.from({ length: secondPage ? 1 : 20 }, (_, index) => ({
      chapter: 2,
      verse: secondPage ? 21 : index + 1,
      chapterName: 'Al-Baqarah',
      arabic: 'نص للاختبار',
      translation: 'Example translation',
      translationName: 'Translator',
    }))

    return route.fulfill({
      json: {
        status: 'ready',
        items,
        nextCursor: secondPage ? null : '2',
        coverage: 'complete',
        matchingAyahs: 21,
      },
    })
  })

  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const search = page.getByRole('textbox', { name: 'Search the Quran' })
  await search.fill('العالمين')
  await search.press('Enter')
  const next = page.getByRole('button', { name: 'Next results' })
  await next.focus()
  await page.keyboard.press('Enter')

  const results = page.getByRole('region', { name: 'Search results' })
  await expect(
    results.getByRole('button', { name: /Al-Baqarah 2:21/ }),
  ).toBeVisible()
  await expect(results).toBeFocused()
  const position = await results.boundingBox()
  const navigation = await page
    .getByRole('navigation', { name: 'Reader controls' })
    .boundingBox()
  if (!position || !navigation)
    throw new Error('Search results and navigation must be visible')
  expect(position.y).toBeGreaterThanOrEqual(navigation.y + navigation.height)
})

test('focuses the requested verse below the controls after a keyboard search at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await mockQuranContent(page)
  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'Search', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('heading', { name: 'Search', exact: true }),
  ).toBeFocused()
  const heading = await page
    .getByRole('heading', { name: 'Search', exact: true })
    .boundingBox()
  const searchNavigation = await page
    .getByRole('navigation', { name: 'Reader controls' })
    .boundingBox()
  if (!heading || !searchNavigation)
    throw new Error('Search heading and navigation must be visible')
  expect(heading.y).toBeGreaterThanOrEqual(
    searchNavigation.y + searchNavigation.height,
  )
  const search = page.getByRole('textbox', { name: 'Search the Quran' })
  await search.fill('1:3')
  await search.press('Enter')
  const verse = page.getByRole('article').filter({ hasText: '1:3' })
  await expect(verse).toBeFocused()
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)
  const position = await verse.boundingBox()
  const navigation = await page
    .getByRole('navigation', { name: 'Reader controls' })
    .boundingBox()
  if (!position || !navigation)
    throw new Error('Verse and navigation must be visible')
  expect(position.y).toBeGreaterThanOrEqual(navigation.y + navigation.height)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(search).toHaveValue('1:3')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Read', pressed: true }),
  ).toBeVisible()
})

test('focuses a long verse below the controls after loading it from search', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockQuranContent(page)
  await page.route(versePagePattern, (route) => {
    if (getVersePageChapter(route) !== 2) return route.fallback()
    return fulfillVersePage(route, {
      verses: [
        {
          number: 255,
          arabic: 'نص '.repeat(200),
          translationHtml: 'Translation '.repeat(200),
        },
      ],
      translationName: 'Translator',
      nextPage: null,
    })
  })
  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search the Quran' }).fill('2:255')
  await page.getByRole('button', { name: 'Search Quran' }).click()
  const verse = page.getByRole('article').filter({ hasText: '2:255' })
  await expect(verse).toBeFocused()
  const position = await verse.boundingBox()
  const navigation = await page
    .getByRole('navigation', { name: 'Reader controls' })
    .boundingBox()
  if (!position || !navigation)
    throw new Error('Verse and navigation must be visible')
  expect(position.y).toBeGreaterThanOrEqual(navigation.y + navigation.height)
})

test('focuses the verse found by reference after reloading the desktop reader', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockQuranContent(page)
  await page.goto('./quran-translation-grammar/')
  await page.reload()
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search the Quran' }).fill('1:3')
  await page.getByRole('button', { name: 'Search Quran' }).click()
  await expect(
    page.getByRole('article').filter({ hasText: '1:3' }),
  ).toBeFocused()
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)
})

for (const textSize of [187.5, 200]) {
  test(`positions the focused verse below tall Reader controls at ${textSize}% text size`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 640, height: 800 })
    await mockQuranContent(page)
    await page.goto('./quran-translation-grammar/')
    await page.addStyleTag({
      content: `html { font-size: ${textSize}%; } .reader-navigation { min-height: 180px; }`,
    })

    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await page.getByRole('textbox', { name: 'Search the Quran' }).fill('1:3')
    await page.getByRole('button', { name: 'Search Quran' }).click()

    const verse = page.getByRole('article').filter({ hasText: '1:3' })
    await expect(verse).toBeFocused()

    const position = await verse.boundingBox()
    const navigation = await page
      .getByRole('navigation', { name: 'Reader controls' })
      .boundingBox()

    if (!position || !navigation)
      throw new Error('Verse and navigation must be visible')

    expect(position.y).toBeGreaterThanOrEqual(navigation.y + navigation.height)
  })
}
