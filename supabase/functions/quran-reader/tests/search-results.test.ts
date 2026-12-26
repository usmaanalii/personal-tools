import { readDocumentedJson } from '../../tests/openapi.ts'
import { expect, it, vi } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import { SearchPageResponseSchema } from '../../../../packages/api-contracts/src/quran-search.ts'
import { buildProviderChapter } from './test-utils/search-chapters'
import {
  buildQuranHandler,
  buildQuranRequest,
  origin,
} from './test-utils/content-requests'

function mockSearchPages(firstPageSize = 20) {
  const hydrateVerse = vi.fn((key: string) =>
    HttpResponse.json({
      verse: {
        verse_number: Number(key.split(':')[1]),
        text_uthmani: 'نص',
        translations: [
          { resource_id: 85, text: 'Merciful &amp; kind<sup>1</sup>' },
        ],
      },
    }),
  )
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/search/api/v1/search',
      ({ request }) => {
        const params = new URL(request.url).searchParams
        const page = Number(params.get('page'))
        const valid =
          params.get('mode') === 'quick' &&
          params.get('indexes') === 'quran' &&
          params.get('size') === '20' &&
          params.get('versesResultsNumber') === '20' &&
          ['العالمين', 'الرحمن'].includes(params.get('query') ?? '')
        const numbers = valid
          ? page === 1
            ? Array.from({ length: firstPageSize }, (_, index) => index + 1)
            : [21]
          : []
        return HttpResponse.json({
          pagination: {
            current_page: page,
            next_page: page === 1 ? 2 : null,
            per_page: 20,
            total_pages: 2,
            total_records: 21,
          },
          result: {
            navigation: numbers.map((number) => ({
              result_type: 'ayah',
              key: `2:${number}`,
            })),
            verses: [],
          },
        })
      },
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: Array.from({ length: 114 }, (_, index) =>
            buildProviderChapter(index + 1, 'Chapter', { verseCount: 286 }),
          ),
        }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/:key',
      ({ params }) => hydrateVerse(String(params.key)),
    ),
  )

  return hydrateVerse
}

it('returns successive Arabic search pages with the same readable ayah total', async () => {
  mockSearchPages()

  const handler = buildQuranHandler()
  const first = SearchPageResponseSchema.parse(
    await (
      await handler(
        buildQuranRequest('v3/search?query=العالمين&language=arabic'),
      )
    ).json(),
  )
  if (first.status !== 'ready') throw new Error('Search unavailable')
  const second = SearchPageResponseSchema.parse(
    await (
      await handler(
        buildQuranRequest(
          `v3/search?query=العالمين&language=arabic&cursor=${first.nextCursor}`,
        ),
      )
    ).json(),
  )
  if (second.status !== 'ready') throw new Error('Search unavailable')

  expect(first.nextCursor).toEqual(expect.any(String))
  expect(second.nextCursor).toBeNull()
  expect([first, second]).toEqual(
    Array.from({ length: 2 }, () =>
      expect.objectContaining({ coverage: 'complete', matchingAyahs: 21 }),
    ),
  )
  expect(
    [...first.items, ...second.items].map((result) => result.verse),
  ).toEqual(Array.from({ length: 21 }, (_, index) => index + 1))
})

it('returns 502 when a search hit resolves to the same verse number in another chapter', async () => {
  mockSearchPages(1)
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/:key',
      () =>
        HttpResponse.json({
          verse: {
            verse_key: '3:1',
            verse_number: 1,
            text_uthmani: 'نص',
            translations: [{ resource_id: 85, text: 'Translation' }],
          },
        }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/search?query=العالمين&language=arabic'),
  )

  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' })
})

it('follows an opaque search continuation and rejects it for another query', async () => {
  mockSearchPages()
  const handler = buildQuranHandler()
  const searchRequest = (query: string, cursor?: string) =>
    buildQuranRequest(
      `v3/search?${new URLSearchParams({ query, language: 'arabic', ...(cursor && { cursor }) })}`,
    )
  const firstRequest = searchRequest('العالمين')
  const first = await handler(firstRequest)

  expect(first.status).toBe(200)
  const page = SearchPageResponseSchema.parse(
    await readDocumentedJson(firstRequest, first),
  )
  if (page.status !== 'ready') throw new Error('Search unavailable')
  const { items, nextCursor, matchingAyahs } = page

  expect(items.map(({ verse }) => verse)).toEqual(
    Array.from({ length: 20 }, (_, index) => index + 1),
  )
  expect(matchingAyahs).toBe(21)
  expect(nextCursor).toEqual(expect.any(String))
  expect(nextCursor).not.toBe('2')

  if (!nextCursor) throw new Error('Expected a search continuation')
  const mismatchRequest = searchRequest('الرحمن', nextCursor)

  const next = await handler(searchRequest('العالمين', nextCursor))
  const mismatch = await handler(mismatchRequest)

  expect(next.status).toBe(200)
  expect(await next.json()).toMatchObject({
    items: [
      {
        chapter: 2,
        verse: 21,
        translation: 'Merciful & kind',
        translationName: 'M.A.S. Abdel Haleem',
      },
    ],
    matchingAyahs: 21,
    nextCursor: null,
  })
  expect(mismatch.status).toBe(400)
  expect(await readDocumentedJson(mismatchRequest, mismatch)).toMatchObject({
    code: 'INVALID_CURSOR',
  })
})

it('returns each readable ayah once and omits the total when a provider page contains other records', async () => {
  const key = '1:2'
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
    ),
    http.get('https://apis-prelive.quran.foundation/search/api/v1/search', () =>
      HttpResponse.json({
        pagination: {
          current_page: 1,
          next_page: null,
          per_page: 20,
          total_records: 3,
        },
        result: {
          navigation: [
            { result_type: 'surah', key: 1 },
            { result_type: 'ayah', key },
            { result_type: 'ayah', key },
          ],
          verses: [],
        },
      }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: Array.from({ length: 114 }, (_, index) =>
            buildProviderChapter(index + 1, 'Chapter', { verseCount: 7 }),
          ),
        }),
    ),
    http.get(
      `https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/${key}`,
      () =>
        HttpResponse.json({
          verse: {
            verse_number: 2,
            text_uthmani: 'نص',
            translations: [{ resource_id: 85, text: 'Translation' }],
          },
        }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/search?query=العالمين&language=arabic'),
  )

  expect(await response.json()).toEqual({
    status: 'ready',
    coverage: 'complete',
    nextCursor: null,
    items: [expect.objectContaining({ chapter: 1, verse: 2 })],
  })
})

it.each([
  {
    environment: 'prelive',
    authHost: 'prelive-oauth2.quran.foundation',
    apiHost: 'apis-prelive.quran.foundation',
  },
  {
    environment: 'production',
    authHost: 'oauth2.quran.foundation',
    apiHost: 'apis.quran.foundation',
  },
])(
  'returns only readable search verses with attributed Content text and separate OAuth scopes in $environment',
  async ({ environment, authHost, apiHost }) => {
    const scopes: string[] = []
    const opening = {
      chapter: 1,
      verse: 3,
      chapterName: 'Al-Fatihah',
      arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
      translation: 'the Lord of Mercy',
      translationName: 'M.A.S. Abdel Haleem',
    }
    const thunder = {
      chapter: 13,
      verse: 30,
      chapterName: "Ar-Ra'd",
      arabic: 'وَهُمْ يَكْفُرُونَ بِالرَّحْمَٰنِ',
      translation: 'yet they deny the Lord of Mercy',
      translationName: opening.translationName,
    }
    const production = environment === 'production'
    const chapters = production
      ? Array.from({ length: 114 }, (_, index) =>
          index === 12
            ? buildProviderChapter(thunder.chapter, thunder.chapterName, {
                verseCount: 43,
              })
            : buildProviderChapter(
                index + 1,
                index === 0 ? opening.chapterName : `Chapter ${index + 1}`,
                { verseCount: 7 },
              ),
        )
      : [
          buildProviderChapter(1, opening.chapterName, { verseCount: 7 }),
          buildProviderChapter(2, 'Al-Baqarah', { verseCount: 286 }),
        ]

    server.use(
      http.post(`https://${authHost}/oauth2/token`, async ({ request }) => {
        const scope =
          new URLSearchParams(await request.text()).get('scope') ?? ''
        scopes.push(scope)
        return HttpResponse.json({
          access_token: `${scope}-token`,
          expires_in: 3600,
        })
      }),
      http.get(`https://${apiHost}/search/api/v1/search`, ({ request }) => {
        expect(request.headers.get('x-auth-token')).toBe('search-token')
        expect(request.headers.get('x-client-id')).toBe('test-client')
        expect(new URL(request.url).searchParams.get('translation_ids')).toBe(
          '85',
        )
        return HttpResponse.json({
          pagination: {
            current_page: 1,
            next_page: null,
            per_page: 5,
            total_pages: 1,
            total_records: 2,
          },
          result: {
            navigation: [],
            verses: [
              { result_type: 'ayah', key: '13:30', name: 'search excerpt' },
              { result_type: 'ayah', key: '1:3', name: 'search excerpt' },
            ],
          },
        })
      }),
      http.get(`https://${apiHost}/content/api/v4/chapters`, () =>
        HttpResponse.json({ chapters }),
      ),
      http.get(
        `https://${apiHost}/content/api/v4/verses/by_key/1:3`,
        ({ request }) => {
          expect(request.headers.get('x-auth-token')).toBe('content-token')
          expect(new URL(request.url).searchParams.get('translations')).toBe(
            '85',
          )
          return HttpResponse.json({
            verse: {
              verse_number: opening.verse,
              text_uthmani: opening.arabic,
              translations: [
                {
                  resource_id: 20,
                  text: 'The Entirely Merciful, the Especially Merciful,',
                },
                { resource_id: 85, text: opening.translation },
              ],
            },
          })
        },
      ),
      ...(production
        ? [
            http.get(
              `https://${apiHost}/content/api/v4/verses/by_key/13:30`,
              () =>
                HttpResponse.json({
                  verse: {
                    verse_number: thunder.verse,
                    text_uthmani: thunder.arabic,
                    translations: [
                      { resource_id: 85, text: thunder.translation },
                    ],
                  },
                }),
            ),
          ]
        : []),
    )
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment,
      origins: [origin],
    })

    const response = await handler(
      buildQuranRequest('v3/search?query=mercy&language=english'),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'ready',
      items: production ? [thunder, opening] : [opening],
      nextCursor: null,
      coverage: production ? 'complete' : 'limited',
    })
    expect(scopes).toEqual(['search', 'content'])
  },
)

it('keeps provider pagination when a page has no verses in the available chapters', async () => {
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'search-token', expires_in: 3600 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: [buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })],
        }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/search/api/v1/search',
      ({ request }) => {
        expect(new URL(request.url).searchParams.get('page')).toBe('1')
        return HttpResponse.json({
          pagination: {
            current_page: 1,
            next_page: 2,
            per_page: 20,
            total_pages: 3,
            total_records: 30,
          },
          result: {
            navigation: [],
            verses: [{ result_type: 'ayah', key: '13:30' }],
          },
        })
      },
    ),
  )
  const response = await buildQuranHandler()(
    buildQuranRequest('v3/search?query=mercy&language=english'),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    status: 'ready',
    items: [],
    nextCursor: expect.any(String),
    coverage: 'limited',
  })
})

it('reports unavailable v3 search when the provider is not configured', async () => {
  const handler = buildQuranHandler({ clientId: '', clientSecret: '' })
  const request = buildQuranRequest('v3/search?query=mercy&language=english')

  const response = await handler(request)

  expect(response.status).toBe(200)
  expect(await readDocumentedJson(request, response)).toEqual({
    status: 'unavailable',
  })
})

it('returns 502 when the combined search and hydration exceed the request deadline', async () => {
  mockSearchPages()
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      async () => {
        await delay(150)

        return HttpResponse.json({
          chapters: [buildProviderChapter(2, 'Chapter', { verseCount: 286 })],
        })
      },
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/:key',
      async ({ params }) => {
        await delay(150)

        return HttpResponse.json({
          verse: {
            verse_number: Number(String(params.key).split(':')[1]),
            text_uthmani: 'نص',
            translations: [{ resource_id: 85, text: 'Merciful' }],
          },
        })
      },
    ),
  )
  const handler = buildQuranHandler({ timeoutMs: 250 })

  const response = await handler(
    buildQuranRequest('v3/search?query=العالمين&language=arabic'),
  )

  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' })
})

it('hydrates only the first 20 distinct verses when the provider overfills a page', async () => {
  const hydrateVerse = mockSearchPages(30)
  const handler = buildQuranHandler()

  const response = await handler(
    buildQuranRequest('v3/search?query=العالمين&language=arabic'),
  )
  const page = SearchPageResponseSchema.parse(await response.json())

  expect(page).toMatchObject({
    status: 'ready',
    nextCursor: expect.any(String),
  })
  if (page.status !== 'ready') throw new Error('Search unavailable')
  expect(page.items.map(({ verse }) => verse)).toEqual(
    Array.from({ length: 20 }, (_, index) => index + 1),
  )
  expect(page.matchingAyahs).toBeUndefined()
  expect(hydrateVerse).toHaveBeenCalledTimes(20)
})
