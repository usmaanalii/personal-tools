import { expect, it, onTestFinished, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test-server'
import { getSearchResults } from './quran-api'
import {
  SearchRequestSchema,
  SearchResponseSchema,
} from '@scratch-pages/api-contracts/quran-search'

it('returns attributed results and the next cursor from v3 search', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-test-key')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  server.use(
    http.get(
      'https://example.supabase.co/functions/v1/quran-reader/v3/search',
      ({ request }) => {
        expect(request.headers.get('apikey')).toBe('public-test-key')
        expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
          query: 'mercy',
          language: 'english',
          cursor: 'previous-cursor',
        })
        return HttpResponse.json({
          status: 'ready',
          items: [
            {
              chapter: 1,
              verse: 3,
              chapterName: 'Al-Fatihah',
              arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
              translation: 'the Lord of Mercy',
              translationName: 'M.A.S. Abdel Haleem',
            },
          ],
          nextCursor: 'following-cursor',
          coverage: 'limited',
        })
      },
    ),
  )

  await expect(
    getSearchResults(
      { query: 'mercy', language: 'english', page: 'previous-cursor' },
      new AbortController().signal,
    ),
  ).resolves.toMatchObject({
    status: 'ready',
    results: [{ chapter: 1, verse: 3, translationName: 'M.A.S. Abdel Haleem' }],
    nextPage: 'following-cursor',
  })
})

it('rejects search results with an invalid verse identity', () => {
  const result = SearchResponseSchema.safeParse({
    status: 'ready',
    results: [
      {
        chapter: 1,
        verse: 0,
        chapterName: 'Al-Fātiḥah',
        arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
        translation: 'the Most Compassionate, Most Merciful,',
        translationName: 'The Clear Quran',
      },
    ],
    nextPage: null,
    coverage: 'complete',
  })
  expect(result.success).toBe(false)
})

it('rejects an empty search query', () => {
  expect(
    SearchRequestSchema.safeParse({
      query: ' ',
      language: 'english',
      page: null,
    }).success,
  ).toBe(false)
})
