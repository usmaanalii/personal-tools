import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import {
  buildQuranHandler,
  buildQuranRequest,
} from './test-utils/content-requests'
import { buildProviderChapter } from './test-utils/search-chapters'

it.each([
  { reason: 'the query is blank', query: ' ', language: 'arabic' },
  {
    reason: 'the query exceeds 100 characters',
    query: 'a'.repeat(101),
    language: 'english',
  },
  {
    reason: 'the language is unsupported',
    query: 'mercy',
    language: 'en',
  },
  {
    reason: 'the cursor is malformed',
    query: 'mercy',
    language: 'english',
    cursor: 'invalid',
  },
  {
    reason: 'the cursor is empty',
    query: 'mercy',
    language: 'english',
    cursor: '',
  },
  {
    reason: 'the cursor exceeds the supported length',
    query: 'mercy',
    language: 'english',
    cursor: 'x'.repeat(2049),
  },
])(
  'returns 400 without requesting a token when $reason',
  async ({ query, language, cursor }) => {
    const params = new URLSearchParams({
      query,
      language,
      ...(cursor !== undefined && { cursor }),
    })
    let tokenRequests = 0
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () => {
        tokenRequests++

        return new HttpResponse(null, { status: 500 })
      }),
    )

    const response = await buildQuranHandler()(
      buildQuranRequest(`v3/search?${params}`),
    )

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ status: 400 })
    expect(tokenRequests).toBe(0)
  },
)

it('returns 400 for repeated search cursor parameters', async () => {
  const response = await buildQuranHandler()(
    buildQuranRequest(
      'v3/search?query=mercy&language=english&cursor=a&cursor=b',
    ),
  )

  expect(response.status).toBe(400)
  expect(await response.json()).toMatchObject({ code: 'INVALID_QUERY' })
})

it('returns 429 when a search result verse is throttled', async () => {
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
    ),
    http.get('https://apis-prelive.quran.foundation/search/api/v1/search', () =>
      HttpResponse.json({
        pagination: { current_page: 1, next_page: null },
        result: {
          navigation: [{ result_type: 'ayah', key: '1:2' }],
          verses: [],
        },
      }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: [buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })],
        }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/1:2',
      () => new HttpResponse(null, { status: 429 }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/search?query=العالمين&language=arabic'),
  )

  expect(response.status).toBe(429)
  expect(await response.json()).toMatchObject({
    code: 'RATE_LIMITED',
  })
})

it('returns canonical Arabic with a range for a marked phrase', async () => {
  const query = 'مذموما مدحورا'
  const prefix = 'يَصْلَىٰهَا '
  const phrase = 'مَذْمُومًا مَّدْحُورًا'
  const arabic = `${prefix}${phrase}`
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
    ),
    http.get('https://apis-prelive.quran.foundation/search/api/v1/search', () =>
      HttpResponse.json({
        pagination: { current_page: 1, next_page: null },
        result: {
          navigation: [
            {
              result_type: 'ayah',
              key: '17:18',
              arabic,
              name: `${prefix}<em>${phrase}</em>`,
            },
          ],
          verses: [],
        },
      }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: [buildProviderChapter(17, 'Al-Isra', { verseCount: 111 })],
        }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/17:18',
      () =>
        HttpResponse.json({
          verse: {
            verse_number: 18,
            text_uthmani: arabic,
            translations: [{ resource_id: 85, text: 'Translation' }],
          },
        }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest(
      `v3/search?${new URLSearchParams({ query, language: 'arabic' })}`,
    ),
  )

  expect(await response.json()).toMatchObject({
    items: [
      { arabic, arabicMatches: [{ start: prefix.length, end: arabic.length }] },
    ],
  })
})

it.each([
  { query: 'ضيزا', providerQuery: 'ضيزى' },
  { query: 'ضيزى', providerQuery: 'ضيزى' },
  { query: 'ضِيزَىٰ', providerQuery: 'ضِيزَىٰ' },
])(
  'returns the attributed verse without a corpus total for $query under limited coverage',
  async ({ query, providerQuery }) => {
    const verse = {
      chapter: 53,
      verse: 22,
      chapterName: 'An-Najm',
      arabic: 'تِلْكَ إِذًا قِسْمَةٌ ضِيزَىٰ',
      translation: 'That would be an unfair division.',
      translationName: 'M.A.S. Abdel Haleem',
    }
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
        HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
      ),
      http.get(
        'https://apis-prelive.quran.foundation/search/api/v1/search',
        ({ request }) => {
          const params = new URL(request.url).searchParams
          const matches =
            params.get('query') === providerQuery &&
            params.get('mode') === 'quick' &&
            params.get('indexes') === 'quran' &&
            params.get('size') === '20' &&
            params.get('versesResultsNumber') === '20' &&
            params.get('get_text') === '1' &&
            params.get('highlight') === '1'
          return HttpResponse.json({
            pagination: {
              current_page: 1,
              next_page: null,
              per_page: 20,
              total_records: 1,
            },
            result: {
              navigation: matches
                ? [{ result_type: 'ayah', key: '53:22' }]
                : [],
              verses: [],
            },
          })
        },
      ),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () =>
          HttpResponse.json({
            chapters: [
              buildProviderChapter(53, verse.chapterName, { verseCount: 62 }),
            ],
          }),
      ),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/53:22',
        () =>
          HttpResponse.json({
            verse: {
              verse_number: verse.verse,
              text_uthmani: verse.arabic,
              translations: [{ resource_id: 85, text: verse.translation }],
            },
          }),
      ),
    )

    const response = await buildQuranHandler()(
      buildQuranRequest(
        `v3/search?${new URLSearchParams({ query, language: 'arabic' })}`,
      ),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'ready',
      items: [verse],
      nextCursor: null,
      coverage: 'limited',
    })
  },
)

it.each([
  { query: 'مذموما مدحورا', number: 18 },
  { query: 'مذموما مخذولا', number: 22 },
])(
  'returns the matching verse for the ordered phrase $query',
  async ({ query, number }) => {
    const key = `17:${number}`
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
        HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
      ),
      http.get(
        'https://apis-prelive.quran.foundation/search/api/v1/search',
        ({ request }) => {
          const params = new URL(request.url).searchParams
          const hit =
            params.get('query') === query &&
            params.get('mode') === 'quick' &&
            params.get('indexes') === 'quran'
          return HttpResponse.json({
            pagination: { current_page: 1, next_page: null },
            result: {
              navigation: hit ? [{ result_type: 'ayah', key }] : [],
              verses: [],
            },
          })
        },
      ),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () =>
          HttpResponse.json({
            chapters: [
              buildProviderChapter(17, 'Al-Isra', { verseCount: 111 }),
            ],
          }),
      ),
      http.get(
        `https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/${key}`,
        () =>
          HttpResponse.json({
            verse: {
              verse_number: number,
              text_uthmani: query,
              translations: [{ resource_id: 85, text: 'Translation' }],
            },
          }),
      ),
    )

    const response = await buildQuranHandler()(
      buildQuranRequest(
        `v3/search?${new URLSearchParams({ query, language: 'arabic' })}`,
      ),
    )

    expect(await response.json()).toEqual({
      status: 'ready',
      items: [
        {
          chapter: 17,
          verse: number,
          chapterName: 'Al-Isra',
          arabic: query,
          translation: 'Translation',
          translationName: 'M.A.S. Abdel Haleem',
        },
      ],
      nextCursor: null,
      coverage: 'limited',
    })
  },
)

it('returns no results for a reversed Arabic phrase', async () => {
  const query = 'مدحورا مذموما'
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/search/api/v1/search',
      ({ request }) => {
        const params = new URL(request.url).searchParams
        const navigation =
          params.get('query') === query &&
          params.get('mode') === 'quick' &&
          params.get('indexes') === 'quran'
            ? []
            : [{ result_type: 'ayah', key: '17:18' }]
        return HttpResponse.json({
          pagination: { current_page: 1, next_page: null },
          result: { navigation, verses: [] },
        })
      },
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: [buildProviderChapter(17, 'Al-Isra', { verseCount: 111 })],
        }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest(
      `v3/search?${new URLSearchParams({ query, language: 'arabic' })}`,
    ),
  )

  expect(await response.json()).toEqual({
    status: 'ready',
    items: [],
    nextCursor: null,
    coverage: 'limited',
  })
})

it('returns no English search results when the provider omits navigation', async () => {
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'token', expires_in: 3600 }),
    ),
    http.get('https://apis-prelive.quran.foundation/search/api/v1/search', () =>
      HttpResponse.json({
        pagination: { current_page: 1, next_page: null },
        result: { verses: [] },
      }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: [buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })],
        }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/search?query=mercy&language=english'),
  )

  expect(await response.json()).toEqual({
    status: 'ready',
    items: [],
    nextCursor: null,
    coverage: 'limited',
  })
})
