import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { expectNextOnLeft } from '../../reading-navigation'
import {
  mockQuranContent,
  versePagePattern,
  getVersePageChapter,
  fulfillVersePage,
} from './content-fixture'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'

for (const reader of [
  'quran-translation-grammar',
  'quran-vocabulary-tracker',
]) {
  test(`${reader} shows Next word to the left of Previous word`, async ({
    page,
  }) => {
    if (reader === 'quran-translation-grammar') {
      await mockQuranContent(page)
      await page.goto('./quran-translation-grammar/')
      await page.getByRole('button', { name: 'بِسْمِ · 1:1:1' }).click()
    } else {
      await page.goto(
        './quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
      )
    }

    await expectNextOnLeft(
      page.getByRole('button', { name: 'Next word' }),
      page.getByRole('button', { name: 'Previous word' }),
    )
  })
}

test('keeps keyboard focus in the word dialog and returns it to the last selected word', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.goto('./quran-translation-grammar/')
  const firstWord = page.getByRole('button', { name: 'بِسْمِ · 1:1:1' })
  await firstWord.focus()
  await page.keyboard.press('Enter')

  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const close = dialog.getByRole('button', { name: 'Close word meaning' })
  const next = dialog.getByRole('button', { name: 'Next word' })
  await expect(dialog).toBeVisible()
  await expect(close).toBeFocused()
  await page.keyboard.press('Tab')
  const grammar = dialog.getByRole('tab', { name: 'Grammar' })
  const dictionary = dialog.getByRole('tab', { name: 'Lane’s' })
  await expect(grammar).toBeFocused()
  await expect(grammar).toHaveAttribute('aria-selected', 'true')
  const dictionaryRequests: string[] = []
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname.endsWith('/chapters/1/verses/1/words/1')
    )
      dictionaryRequests.push(request.url())
  })
  await page.keyboard.press('ArrowRight')
  const hans = dialog.getByRole('tab', { name: 'Hans Wehr' })
  await expect(hans).toBeFocused()
  await expect(hans).toHaveAttribute('aria-selected', 'false')
  await page.keyboard.press('ArrowRight')
  await expect(dictionary).toBeFocused()
  await expect(dictionary).toHaveAttribute('aria-selected', 'false')
  expect(dictionaryRequests).toEqual([])
  await page.keyboard.press('ArrowLeft')
  await expect(hans).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(grammar).toBeFocused()
  await expect(dialog.getByText('Stem · Noun')).toBeVisible()
  const accessibility = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze()
  expect(accessibility.violations).toEqual([])
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(next).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await next.click()
  await expect(dialog.getByText('of Allah')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'اللَّهِ · 1:1:2' })).toBeFocused()
})

test('keeps focus inside word details while the next reader page loads', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.route(versePagePattern, async (route) => {
    const query = new URL(route.request().url()).searchParams
    if (getVersePageChapter(route) !== 2) return route.fallback()
    const firstPage = query.get('page') === '1'
    const number = firstPage ? 20 : 21
    const word = buildWord({ chapter: 2, verse: number })
    return fulfillVersePage(route, {
      verses: [
        {
          number,
          arabic: word.arabic,
          translationHtml: `Translation 2:${number}`,
          words: [word],
        },
      ],
      translationName: 'Fixture translation',
      nextPage: firstPage ? 2 : null,
    })
  })
  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'Chapters' }).click()
  await page.getByRole('button', { name: /^2\s*Al-Baqarah/ }).click()
  const openingWord = page.getByRole('button', { name: 'بِسْمِ · 2:20:1' })
  await openingWord.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const element = await dialog.elementHandle()
  const next = dialog.getByRole('button', { name: 'Next word' })
  await next.press('Enter')
  await expect(dialog.getByText('Al-Baqarah · Verse 21')).toBeVisible()
  expect(await element?.evaluate((node) => node.isConnected)).toBe(true)
  await expect(next).toBeFocused()
  await expect(dialog).toBeInViewport({ ratio: 1 })
  await expect(next).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  const destinationWord = page.getByRole('button', { name: 'بِسْمِ · 2:21:1' })
  await expect(destinationWord).toBeFocused()
  await expect(destinationWord).toBeInViewport()
})

test('keeps long meanings scrollable and the dialog in view after rotation', async ({
  page,
}, testInfo) => {
  await mockQuranContent(page, {
    meaning: 'A long word explanation. '.repeat(120),
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'بِسْمِ · 1:1:1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Stem · Noun')).toBeVisible()
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true)
  await expect(dialog).toBeInViewport({ ratio: 1 })
  const panel = dialog.getByRole('tabpanel', { name: 'Grammar' })
  await panel.focus()
  await panel.press('End')
  const sources = dialog.getByRole('button', { name: 'Source notes' })
  await expect(sources).toBeInViewport()
  await sources.click()

  const notes = page.getByRole('dialog', { name: 'Source notes' })
  await expect(
    notes.getByRole('note', { name: 'Word sources' }),
  ).toBeInViewport()

  await page.keyboard.press('Escape')

  await expect(sources).toBeFocused()
  await expect(dialog.getByLabel('Word summary')).toBeInViewport()
  await expect(
    dialog.getByRole('button', { name: 'Close word meaning' }),
  ).toBeInViewport()
  await expect(
    dialog.getByRole('button', { name: 'Next word' }),
  ).toBeInViewport()
  await page.screenshot({
    path: testInfo.outputPath('word-details-mobile.png'),
  })
  await dialog.getByRole('button', { name: 'Next word' }).click()
  await expect(dialog.getByText('of Allah', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Previous word' }).click()
  await expect(dialog.getByText(/^A long word explanation\./)).toBeVisible()

  await page.setViewportSize({ width: 740, height: 360 })
  await expect(dialog).toBeVisible()
  await expect(dialog).toBeInViewport({ ratio: 1 })

  await dialog.getByRole('button', { name: 'Close word meaning' }).click()
  await expect(dialog).toBeHidden()
})

// Native focus must survive the loading state and removal of the retry control.
test('keeps the dialog in place and focuses the analysis after a successful grammar retry', async ({
  page,
}) => {
  await mockQuranContent(page, {
    temporaryGrammarFailure: true,
  })

  let complete = () => {}
  const pending = new Promise<void>((resolve) => {
    complete = resolve
  })

  await page.route('**/chapters/1/verses/1/words/1?*', async (route) => {
    const params = new URL(route.request().url()).searchParams

    if (params.get('include') !== 'grammar')
      return route.fulfill({ status: 503 })

    await pending
    await route.continue()
  })

  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'بِسْمِ · 1:1:1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const retry = dialog.getByRole('button', { name: 'Retry grammar' })
  const beforeRetry = await dialog.boundingBox()
  await retry.focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('status')).toHaveText('Loading grammar…')
  await expect(retry).toBeFocused()
  await expect(retry).toHaveAttribute('aria-disabled', 'true')
  expect(await dialog.boundingBox()).toEqual(beforeRetry)
  const loadingAccessibility = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze()
  expect(loadingAccessibility.violations).toEqual([])
  complete()
  await expect(
    dialog.getByRole('region', { name: 'Grammar analysis' }),
  ).toBeFocused()
  await expect(dialog.getByText('Stem · Noun')).toBeVisible()
  expect(await dialog.boundingBox()).toEqual(beforeRetry)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'بِسْمِ · 1:1:1' })).toBeFocused()
})
