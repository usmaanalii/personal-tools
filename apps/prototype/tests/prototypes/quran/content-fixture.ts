import type { Page, Route } from '@playwright/test'
import type { VersesResponse } from '@scratch-pages/api-contracts/quran'
import {
  chapters,
  alFatihah,
  buildOpeningVerse,
  buildVersePageFixture,
} from '@prototype/src/features/quran/quran-fixtures.test-data'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import { enrichGrammar } from 'edge-functions/quran-reader/morphology'

// Browser UI fixture: this does not exercise the hosted Edge Function or Quran API.
export async function mockQuranContent(
  page: Page,
  options: { meaning?: string; temporaryGrammarFailure?: boolean } = {},
) {
  const source = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  const response: VersesResponse = await enrichGrammar(
    {
      verses: alFatihah.map((verse) => ({
        number: verse.number,
        arabic: verse.arabic,
        translationHtml: verse.translation,
        ...(verse.number === 1
          ? { words: buildOpeningVerse(options.meaning).words }
          : {}),
      })),
      translationName: 'Dr. Mustafa Khattab, The Clear Quran',
      nextPage: null,
    },
    1,
    new AbortController().signal,
    async () => source,
  )
  await page.route('**/functions/v1/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )
  await page.route(versePagePattern, (route) => {
    const params = new URL(route.request().url()).searchParams
    if (getVersePageChapter(route) !== 1 || params.get('page') !== '1') {
      return route.fulfill({
        status: 404,
        json: { error: 'No fixture for this chapter and page' },
      })
    }
    const json = options.temporaryGrammarFailure
      ? {
          ...response,
          verses: response.verses.map((verse) => ({
            ...verse,
            words: verse.words?.map((word) => ({
              ...word,
              grammar: { status: 'temporarily_unavailable' as const },
            })),
          })),
        }
      : response
    return fulfillVersePage(route, json)
  })
  return response
}

export const versePagePattern =
  '**/functions/v1/quran-reader/v3/chapters/*/verses?*'

export function getVersePageChapter(route: Route) {
  return Number(new URL(route.request().url()).pathname.split('/').at(-2))
}

export function fulfillVersePage(route: Route, response: VersesResponse) {
  return route.fulfill({
    json: buildVersePageFixture(getVersePageChapter(route), response),
  })
}
