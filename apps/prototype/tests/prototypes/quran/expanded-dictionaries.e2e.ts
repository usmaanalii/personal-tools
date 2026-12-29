import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { WordSchema } from '@scratch-pages/api-contracts/quran'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import { enrichGrammar } from 'edge-functions/quran-reader/morphology'
import {
  mockQuranContent,
  versePagePattern,
  getVersePageChapter,
  fulfillVersePage,
} from './content-fixture'

// Pinned verse/reference fixture; both dictionaries use the actual local Deno
// entry point and generated source assets. This proves browser continuation
// and backend wiring, not hosted bundling or live Quran Foundation access.
test('loads more Lane entries and links the expanded Mufradāt entry to its source', async ({
  page,
}, testInfo) => {
  const reference = z
    .object({ words: z.array(WordSchema) })
    .parse(
      JSON.parse(
        readFileSync(
          '../../supabase/functions/quran-reader/assets/data/quran/foundation-chapters-1-2.json',
          'utf8',
        ),
      ),
    )
  const verseWords = reference.words.filter(
    (item) => item.chapter === 2 && item.verse === 2,
  )
  const word = verseWords.find((item) => item.position === 2)
  if (!word) throw new Error('Missing pinned book occurrence')
  const chapter = importCorpus(
    '(2:2:2:1)\t{lo\tDET\tPREFIX|Al+\n(2:2:2:2)\tkita`bu\tN\tSTEM|POS:N|LEM:kita`b|ROOT:ktb|M|NOM',
  ).chapters['2']
  const verses = await enrichGrammar(
    {
      verses: [
        {
          number: 2,
          arabic: verseWords.map((item) => item.arabic).join(' '),
          translationHtml: 'Reference fixture',
          words: verseWords,
        },
      ],
      translationName: 'Pinned reference fixture',
      nextPage: null,
    },
    2,
    new AbortController().signal,
    async () => chapter,
  )
  expect(verses.verses[0]?.words?.[1]?.grammar?.status).toBe('available')
  await mockQuranContent(page)
  await page.route(versePagePattern, (route) =>
    getVersePageChapter(route) === 2
      ? fulfillVersePage(route, verses)
      : route.fallback(),
  )
  const requests: string[] = []
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname.endsWith('/chapters/2/verses/2/words/2')
    )
      requests.push(request.url())
  })
  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'Chapters' }).click()
  await page.getByRole('button', { name: /^2\s*Al-Baqarah/ }).click()
  await page.getByRole('button', { name: `${word.arabic} · 2:2:2` }).click()
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  await dialog.getByRole('tab', { name: 'Lane’s' }).click()
  await expect(
    dialog.getByText('2 entries match this reading so far'),
  ).toBeVisible()
  await expect(dialog.getByRole('article')).toHaveCount(0)
  await dialog.getByRole('button', { name: /^1 A thing/ }).click()
  await expect(dialog.getByRole('article')).toHaveCount(1)
  await dialog.getByRole('button', { name: /^2 .*The ceremony/ }).click()
  await expect(dialog.getByRole('article').first()).toHaveAccessibleDescription(
    'Entry n36634',
  )
  await expect(dialog.getByRole('article').last()).toHaveAccessibleDescription(
    'Entry n42947',
  )
  await dialog.getByText('Related entries (10) so far').click()
  await expect(dialog.getByRole('article')).toHaveCount(12)
  expect(requests).toHaveLength(1)
  await dialog.getByRole('button', { name: 'Load more Lane entries' }).click()
  await expect(dialog.getByRole('article')).toHaveCount(22)
  expect(requests).toHaveLength(2)
  expect(new URL(requests[1] ?? '').searchParams.has('laneCursor')).toBe(true)
  // Checks provenance survives browser continuation and the second backend page.
  const lastEntry = dialog.getByRole('article').last()
  await expect(lastEntry.getByText(/Related to root/)).toHaveText(
    'Related to root · كتب',
  )
  await lastEntry.getByRole('heading').scrollIntoViewIfNeeded()
  await expect(
    dialog.getByRole('group', { name: 'Word summary' }),
  ).toBeInViewport()
  await page.screenshot({
    path: testInfo.outputPath('lane-root-provenance.png'),
  })
  await dialog.getByRole('tab', { name: 'Mufradāt' }).click()
  const article = dialog.getByRole('article', { name: 'كتب' })
  await expect(article).toBeVisible()
  expect(requests).toHaveLength(2)
  await article.getByRole('button', { name: 'Read full Arabic entry' }).click()
  await dialog.getByText('Where this appears').click()
  await expect(
    dialog.getByRole('link', { name: 'OpenITI original · jk-l13005' }),
  ).toHaveAttribute('href', /#L13005-L13094$/)
  expect(
    (await new AxeBuilder({ page }).include('[role="dialog"]').analyze())
      .violations,
  ).toEqual([])
  await page.screenshot({
    path: testInfo.outputPath('expanded-dictionaries.png'),
  })
})
