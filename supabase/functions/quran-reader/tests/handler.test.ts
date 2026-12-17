import { describe, expect, it, vi } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import { resolveQuranCredentials } from '../environment.ts'
import { resolveQuranOrigins } from '../../_shared/quran-foundation/origins.ts'
import { SearchResponseSchema } from '../../../../packages/api-contracts/src/quran-search.ts'

const origin = 'https://usmaanalii.github.io'

it('defaults to the Pages origin only when the allowed origins are unset', async () => {
  const credentials = resolveQuranCredentials({})
  const defaultOrigins = createQuranHandler({
    ...credentials,
    origins: resolveQuranOrigins(undefined),
  })
  const emptyOrigins = createQuranHandler({
    ...credentials,
    origins: resolveQuranOrigins(''),
  })
  const preflight = buildQuranRequest('chapters', { method: 'OPTIONS' })

  const allowed = await defaultOrigins(preflight)
  const denied = await emptyOrigins(preflight)

  expect(allowed.status).toBe(204)
  expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  expect(denied.status).toBe(403)
  expect(denied.headers.get('Access-Control-Allow-Origin')).toBeNull()
})

it('returns the production credential pair or defaults legacy credentials to pre-live', () => {
  expect(
    resolveQuranCredentials({
      QF_ENV: 'production',
      QF_PRELIVE_CLIENT_ID: 'pre-id',
      QF_PRELIVE_CLIENT_SECRET: 'pre-secret',
      QF_PRODUCTION_CLIENT_ID: 'prod-id',
      QF_PRODUCTION_CLIENT_SECRET: 'prod-secret',
    }),
  ).toEqual({
    environment: 'production',
    clientId: 'prod-id',
    clientSecret: 'prod-secret',
  })
  expect(
    resolveQuranCredentials({
      QF_CLIENT_ID: 'legacy-id',
      QF_CLIENT_SECRET: 'legacy-secret',
    }),
  ).toEqual({
    environment: 'prelive',
    clientId: 'legacy-id',
    clientSecret: 'legacy-secret',
  })
})

it('returns 503 when a partial pre-live credential pair is configured alongside legacy credentials', async () => {
  const credentials = resolveQuranCredentials({
    QF_PRELIVE_CLIENT_ID: 'new-client',
    QF_CLIENT_ID: 'legacy-client',
    QF_CLIENT_SECRET: 'legacy-secret',
  })

  const handler = createQuranHandler({ ...credentials, origins: [origin] })
  const response = await handler(buildQuranRequest())

  expect(response.status).toBe(503)
})

function buildQuranHandler() {
  return createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
  })
}
function buildQuranRequest(
  path = 'chapters',
  {
    method = 'GET',
    requestOrigin = origin,
  }: {
    method?: string
    requestOrigin?: string
  } = {},
) {
  return new Request(`https://example.com/functions/v1/quran-reader/${path}`, {
    method,
    headers: { Origin: requestOrigin },
  })
}
function mockUpstreamChapters() {
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'private-token', expires_in: 3600 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      ({ request }) => {
        expect(request.headers.get('x-auth-token')).toBe('private-token')
        return HttpResponse.json({ chapters: [{ id: 1 }] })
      },
    ),
  )
}
function mockTokensAndBuildHandler() {
  let tokens = 0

  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () => {
      tokens++

      return HttpResponse.json({
        access_token: `content-${tokens}`,
        expires_in: 3600,
      })
    }),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      ({ request }) =>
        request.headers.get('x-auth-token') === `content-${tokens}`
          ? HttpResponse.json({ chapters: [{ id: 1 }] })
          : new HttpResponse(null, { status: 401 }),
    ),
  )

  return { handler: buildQuranHandler(), tokenCount: () => tokens }
}
function buildProviderChapter(
  id: number,
  name: string,
  { verseCount }: { verseCount: number },
) {
  return {
    id,
    name_simple: name,
    name_arabic: 'سورة',
    translated_name: { name },
    verses_count: verseCount,
    revelation_place: 'makkah',
  }
}

it.each([
  { reason: 'the query is blank', query: ' ', language: 'arabic', page: '1' },
  {
    reason: 'the query exceeds 100 characters',
    query: 'a'.repeat(101),
    language: 'english',
    page: '1',
  },
  {
    reason: 'the language is unsupported',
    query: 'mercy',
    language: 'en',
    page: '1',
  },
  {
    reason: 'the page is zero',
    query: 'mercy',
    language: 'english',
    page: '0',
  },
  {
    reason: 'the page starts with a zero',
    query: 'mercy',
    language: 'english',
    page: '02',
  },
  {
    reason: 'the page exceeds three digits',
    query: 'mercy',
    language: 'english',
    page: '1000',
  },
])(
  'returns 400 without requesting a token when $reason',
  async ({ query, language, page }) => {
    const params = new URLSearchParams({ query, language, page })
    let tokenRequests = 0
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () => {
        tokenRequests++

        return new HttpResponse(null, { status: 500 })
      }),
    )

    const response = await buildQuranHandler()(
      buildQuranRequest(`v2/search?${params}`),
    )

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Invalid search request.' })
    expect(tokenRequests).toBe(0)
  },
)

it('returns 400 for repeated search page parameters', async () => {
  const response = await buildQuranHandler()(
    buildQuranRequest('v2/search?query=mercy&language=english&page=1&page=2'),
  )

  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: 'Invalid content request.' })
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
    buildQuranRequest('v2/search?query=العالمين&language=arabic'),
  )

  expect(response.status).toBe(429)
  expect(await response.json()).toEqual({
    error: 'Quran search is temporarily unavailable. Please try again.',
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
      `v2/search?${new URLSearchParams({ query, language: 'arabic' })}`,
    ),
  )

  expect(await response.json()).toMatchObject({
    results: [
      { arabic, arabicMatches: [{ start: prefix.length, end: arabic.length }] },
    ],
  })
})

it.each([
  { query: 'ضيزا', providerQuery: 'ضيزى' },
  { query: 'ضيزى', providerQuery: 'ضيزى' },
  { query: 'ضِيزَىٰ', providerQuery: 'ضِيزَىٰ' },
])(
  'returns the attributed verse without a corpus total for a supported spelling under limited coverage',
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
        `v2/search?${new URLSearchParams({ query, language: 'arabic' })}`,
      ),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'ready',
      results: [verse],
      nextPage: null,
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
        `v2/search?${new URLSearchParams({ query, language: 'arabic' })}`,
      ),
    )

    expect(await response.json()).toEqual({
      status: 'ready',
      results: [
        {
          chapter: 17,
          verse: number,
          chapterName: 'Al-Isra',
          arabic: query,
          translation: 'Translation',
          translationName: 'M.A.S. Abdel Haleem',
        },
      ],
      nextPage: null,
      coverage: 'limited',
    })
  },
)

it('returns successive Arabic search pages with the same readable ayah total', async () => {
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
          params.get('query') === 'العالمين'
        const numbers = valid
          ? page === 1
            ? Array.from({ length: 20 }, (_, index) => index + 1)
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
      ({ params }) =>
        HttpResponse.json({
          verse: {
            verse_number: Number(String(params.key).split(':')[1]),
            text_uthmani: 'نص',
            translations: [{ resource_id: 85, text: 'Translation' }],
          },
        }),
    ),
  )

  const handler = buildQuranHandler()
  const first = SearchResponseSchema.parse(
    await (
      await handler(
        buildQuranRequest('v2/search?query=العالمين&language=arabic'),
      )
    ).json(),
  )
  if (first.status !== 'ready') throw new Error('Search unavailable')
  const second = SearchResponseSchema.parse(
    await (
      await handler(
        buildQuranRequest(
          `v2/search?query=العالمين&language=arabic&page=${first.nextPage}`,
        ),
      )
    ).json(),
  )
  if (second.status !== 'ready') throw new Error('Search unavailable')

  expect(first.nextPage).toBe('2')
  expect(second.nextPage).toBeNull()
  expect([first, second]).toEqual(
    Array.from({ length: 2 }, () =>
      expect.objectContaining({ coverage: 'complete', matchingAyahs: 21 }),
    ),
  )
  expect(
    [...first.results, ...second.results].map((result) => result.verse),
  ).toEqual(Array.from({ length: 21 }, (_, index) => index + 1))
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
    buildQuranRequest('v2/search?query=العالمين&language=arabic'),
  )

  expect(await response.json()).toEqual({
    status: 'ready',
    coverage: 'complete',
    nextPage: null,
    results: [expect.objectContaining({ chapter: 1, verse: 2 })],
  })
})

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
      `v2/search?${new URLSearchParams({ query, language: 'arabic' })}`,
    ),
  )

  expect(await response.json()).toEqual({
    status: 'ready',
    results: [],
    nextPage: null,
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
    buildQuranRequest('v2/search?query=mercy&language=english'),
  )

  expect(await response.json()).toEqual({
    status: 'ready',
    results: [],
    nextPage: null,
    coverage: 'limited',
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
      buildQuranRequest('v2/search?query=mercy&language=english'),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'ready',
      results: production ? [thunder, opening] : [opening],
      nextPage: null,
      coverage: production ? 'complete' : 'limited',
    })
    expect(scopes).toEqual(['search', 'content'])
  },
)

it('renews a rejected Search token and reuses the Content token', async () => {
  const scopes: string[] = []
  server.use(
    http.post(
      'https://prelive-oauth2.quran.foundation/oauth2/token',
      async ({ request }) => {
        const scope =
          new URLSearchParams(await request.text()).get('scope') ?? ''
        scopes.push(scope)
        return HttpResponse.json({
          access_token: `${scope}-${scopes.length}`,
          expires_in: 3600,
        })
      },
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      ({ request }) =>
        request.headers.get('x-auth-token') === 'content-1'
          ? HttpResponse.json({
              chapters: [
                buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 }),
              ],
            })
          : new HttpResponse(null, { status: 401 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/search/api/v1/search',
      ({ request }) =>
        request.headers.get('x-auth-token') === 'search-3'
          ? HttpResponse.json({
              pagination: {
                current_page: 1,
                next_page: null,
                per_page: 20,
                total_pages: 0,
                total_records: 0,
              },
              result: { navigation: [], verses: [] },
            })
          : new HttpResponse(null, { status: 401 }),
    ),
  )
  const handler = buildQuranHandler()
  expect((await handler(buildQuranRequest('chapters'))).status).toBe(200)
  const response = await handler(
    buildQuranRequest('v2/search?query=mercy&language=english'),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    status: 'ready',
    results: [],
    nextPage: null,
    coverage: 'limited',
  })
  expect((await handler(buildQuranRequest('chapters'))).status).toBe(200)
  expect(scopes).toEqual(['content', 'search', 'search'])
})

it('renews a rejected Content token while enriching a search result', async () => {
  let contentTokens = 0
  server.use(
    http.post(
      'https://prelive-oauth2.quran.foundation/oauth2/token',
      async ({ request }) => {
        const scope = new URLSearchParams(await request.text()).get('scope')
        return HttpResponse.json({
          access_token:
            scope === 'search' ? 'search-token' : `content-${++contentTokens}`,
          expires_in: 3600,
        })
      },
    ),
    http.get('https://apis-prelive.quran.foundation/search/api/v1/search', () =>
      HttpResponse.json({
        pagination: {
          current_page: 1,
          next_page: null,
          per_page: 20,
          total_pages: 1,
          total_records: 1,
        },
        result: {
          navigation: [],
          verses: [{ result_type: 'ayah', key: '1:3' }],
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
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/1:3',
      ({ request }) =>
        request.headers.get('x-auth-token') === 'content-2'
          ? HttpResponse.json({
              verse: {
                verse_number: 3,
                text_uthmani: 'الرَّحْمَٰنِ',
                translations: [{ resource_id: 85, text: 'Merciful' }],
              },
            })
          : new HttpResponse(null, { status: 401 }),
    ),
  )
  const response = await buildQuranHandler()(
    buildQuranRequest('v2/search?query=mercy&language=english'),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    status: 'ready',
    results: [{ chapter: 1, verse: 3, translation: 'Merciful' }],
  })
  expect(contentTokens).toBe(2)
})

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
        expect(new URL(request.url).searchParams.get('page')).toBe('2')
        return HttpResponse.json({
          pagination: {
            current_page: 2,
            next_page: 3,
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
    buildQuranRequest('v2/search?query=mercy&language=english&page=2'),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    status: 'ready',
    results: [],
    nextPage: '3',
    coverage: 'limited',
  })
})
describe('Quran content proxy', () => {
  it('returns content to simultaneous requests using one token', async () => {
    const { handler, tokenCount } = mockTokensAndBuildHandler()

    const responses = await Promise.all([
      handler(buildQuranRequest()),
      handler(buildQuranRequest()),
    ])

    expect(responses.map((response) => response.status)).toEqual([200, 200])
    expect(
      await Promise.all(responses.map((response) => response.json())),
    ).toEqual([{ chapters: [{ id: 1 }] }, { chapters: [{ id: 1 }] }])
    expect(tokenCount()).toBe(1)
  })

  it('reuses a refreshed token when a delayed request rejects the old token', async () => {
    const delayedRequestStarted = Promise.withResolvers<void>()
    const releaseDelayedRequest = Promise.withResolvers<void>()
    const chapterContent = { chapters: [{ id: 2 }] }
    let issuedTokens = 0
    let staleRequests = 0

    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
        HttpResponse.json({
          access_token: `content-${++issuedTokens}`,
          expires_in: 3600,
        }),
      ),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        async ({ request }) => {
          const token = request.headers.get('x-auth-token')
          if (token === 'content-2') return HttpResponse.json(chapterContent)

          if (token === 'content-1' && ++staleRequests === 1) {
            delayedRequestStarted.resolve()
            await releaseDelayedRequest.promise
          }

          return new HttpResponse(null, { status: 401 })
        },
      ),
    )
    const handler = buildQuranHandler()

    const delayed = handler(buildQuranRequest())
    try {
      await Promise.race([delayedRequestStarted.promise, delayed])
      const refreshed = await handler(buildQuranRequest())

      expect(refreshed.status).toBe(200)
      expect(await refreshed.json()).toEqual(chapterContent)
    } finally {
      releaseDelayedRequest.resolve()
    }
    const recovered = await delayed

    expect(recovered.status).toBe(200)
    expect(await recovered.json()).toEqual(chapterContent)
    expect(staleRequests).toBe(2)
    expect(issuedTokens).toBe(2)
  })

  it('renews the token when less than 30 seconds remain', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    const { handler, tokenCount } = mockTokensAndBuildHandler()
    await handler(buildQuranRequest())

    vi.setSystemTime(3_570_001)
    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ chapters: [{ id: 1 }] })
    expect(tokenCount()).toBe(2)
  })

  it('renews the token when exactly 30 seconds remain', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    const { handler, tokenCount } = mockTokensAndBuildHandler()
    await handler(buildQuranRequest())

    vi.setSystemTime(3_570_000)
    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ chapters: [{ id: 1 }] })
    expect(tokenCount()).toBe(2)
  })

  it('reuses the token while more than 30 seconds remain', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    const { handler, tokenCount } = mockTokensAndBuildHandler()
    await handler(buildQuranRequest())

    vi.setSystemTime(3_569_999)
    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ chapters: [{ id: 1 }] })
    expect(tokenCount()).toBe(1)
  })

  it.each([
    {
      reason: 'the client sends POST to a read-only route',
      path: 'chapters',
      method: 'POST',
      status: 405,
      error: 'Method not allowed.',
    },
    {
      reason: 'the route is unknown',
      path: 'https://untrusted.example',
      method: 'GET',
      status: 400,
      error: 'Invalid content request.',
    },
    {
      reason: 'the chapter exceeds 114',
      path: 'verses?chapter=115',
      method: 'GET',
      status: 400,
      error: 'Invalid chapter or page.',
    },
    {
      reason: 'the verse page has more than two digits',
      path: 'verses?chapter=1&page=999',
      method: 'GET',
      status: 400,
      error: 'Invalid chapter or page.',
    },
    {
      reason: 'a query parameter is unsupported',
      path: 'chapters?url=https://untrusted.example',
      method: 'GET',
      status: 400,
      error: 'Invalid content request.',
    },
  ])(
    'returns HTTP $status when $reason',
    async ({ path, method, status, error }) => {
      const response = await buildQuranHandler()(
        buildQuranRequest(path, { method }),
      )

      expect(response.status).toBe(status)
      expect(await response.json()).toEqual({ error })
    },
  )

  it('rejects an untrusted origin without exposing content or allowing CORS', async () => {
    const response = await buildQuranHandler()(
      buildQuranRequest('chapters', {
        requestOrigin: 'https://untrusted.example',
      }),
    )

    expect(response.status).toBe(403)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(await response.text()).toBe('')
  })

  it('allows a read-only preflight from a trusted origin', async () => {
    const response = await buildQuranHandler()(
      buildQuranRequest('chapters', { method: 'OPTIONS' }),
    )

    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe(
      'GET, OPTIONS',
    )
    expect(await response.text()).toBe('')
  })

  it('returns a configuration error when Quran content credentials are missing', async () => {
    const unconfigured = createQuranHandler({
      clientId: '',
      clientSecret: '',
      environment: 'prelive',
      origins: [origin],
    })
    const response = await unconfigured(buildQuranRequest())

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: 'Quran content is not configured yet.',
    })
  })

  it('returns a configuration error when the Quran environment is unsupported', async () => {
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment: 'invalid',
      origins: [origin],
    })

    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: 'Quran content is not configured yet.',
    })
  })

  it('renews an invalid token once and returns a safe error if the retry also fails', async () => {
    let tokens = 0
    let calls = 0
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () => {
        tokens++
        return HttpResponse.json({
          access_token: `token-${tokens}`,
          expires_in: 3600,
        })
      }),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () => {
          calls++
          return HttpResponse.json(
            { error: 'upstream private detail' },
            { status: 401 },
          )
        },
      ),
    )
    const response = await buildQuranHandler()(buildQuranRequest())
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({
      error: 'Quran content is temporarily unavailable. Please try again.',
    })
    expect(tokens).toBe(2)
    expect(calls).toBe(2)
  })
  it('returns a safe error and skips content when token acquisition times out', async () => {
    let contentRequests = 0

    server.use(
      http.post(
        'https://prelive-oauth2.quran.foundation/oauth2/token',
        async () => {
          await delay(250)

          return HttpResponse.json({
            access_token: 'late-token',
            expires_in: 3600,
          })
        },
      ),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () => {
          contentRequests++

          return HttpResponse.json({ chapters: [{ id: 1 }] })
        },
      ),
    )
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment: 'prelive',
      origins: [origin],
      timeoutMs: 50,
    })

    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({
      error: 'Quran content is temporarily unavailable. Please try again.',
    })
    expect(contentRequests).toBe(0)
  })
  it('returns 502 for a cancelled request and 200 for the other request sharing its token', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const tokenStarted = Promise.withResolvers<void>()
    const releaseToken = Promise.withResolvers<void>()
    const token = vi.fn(async () => {
      tokenStarted.resolve()
      await releaseToken.promise
      return HttpResponse.json({
        access_token: 'shared-token',
        expires_in: 3600,
      })
    })

    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', token),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
        () => HttpResponse.json({ verses: [] }),
      ),
    )

    const handle = buildQuranHandler()
    const controller = new AbortController()
    const cancelled = handle(
      new Request(buildQuranRequest('v2/verses?chapter=1'), {
        signal: controller.signal,
      }),
    )

    try {
      await tokenStarted.promise
      const remaining = handle(buildQuranRequest('verses?chapter=1'))
      controller.abort()
      await vi.advanceTimersByTimeAsync(0)

      expect(
        (await Promise.race([cancelled, Promise.resolve(null)]))?.status,
      ).toBe(502)

      releaseToken.resolve()
      const response = await remaining

      expect(response.status).toBe(200)
      expect(token).toHaveBeenCalledTimes(1)
    } finally {
      releaseToken.resolve()
      vi.useRealTimers()
    }
  })

  it('returns 502 and aborts an in-flight Quran Foundation verse request when the reader cancels', async () => {
    mockUpstreamChapters()
    const started = Promise.withResolvers<AbortSignal>()
    const release = Promise.withResolvers<void>()

    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
        async ({ request }) => {
          started.resolve(request.signal)
          await release.promise
          return HttpResponse.json({ verses: [] })
        },
      ),
    )

    const controller = new AbortController()
    const pending = buildQuranHandler()(
      new Request(buildQuranRequest('v2/verses?chapter=1'), {
        signal: controller.signal,
      }),
    )
    const upstreamSignal = await started.promise

    controller.abort()
    release.resolve()
    const response = await pending

    expect(upstreamSignal.aborted).toBe(true)
    expect(response.status).toBe(502)
  })

  it('requests English translation 85 in pre-live', async () => {
    mockUpstreamChapters()
    let translationId = ''
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
        ({ request }) => {
          translationId =
            new URL(request.url).searchParams.get('translations') ?? ''
          return HttpResponse.json({ verses: [] })
        },
      ),
    )
    expect(
      (await buildQuranHandler()(buildQuranRequest('verses?chapter=1'))).status,
    ).toBe(200)
    expect(translationId).toBe('85')
  })
  it('returns an Abdel Haleem translation for a verse from chapter 3 in production', async () => {
    server.use(
      http.post(
        'https://oauth2.quran.foundation/oauth2/token',
        ({ request }) => {
          expect(request.headers.get('Authorization')).toBe(
            `Basic ${btoa('production-client:production-secret')}`,
          )
          return HttpResponse.json({
            access_token: 'production-token',
            expires_in: 3600,
          })
        },
      ),
      http.get(
        'https://apis.quran.foundation/content/api/v4/verses/by_chapter/3',
        ({ request }) => {
          expect(request.headers.get('x-auth-token')).toBe('production-token')
          expect(request.headers.get('x-client-id')).toBe('production-client')
          const translation =
            new URL(request.url).searchParams.get('translations') === '85'
              ? { translations: [{ resource_id: 85, text: 'Alif Lam Mim' }] }
              : {}

          return HttpResponse.json({
            verses: [{ verse_number: 1, text_uthmani: 'الٓمٓ', ...translation }],
            pagination: { next_page: 2 },
          })
        },
      ),
    )

    const handler = createQuranHandler({
      clientId: 'production-client',
      clientSecret: 'production-secret',
      environment: 'production',
      origins: [origin],
    })
    const response = await handler(buildQuranRequest('v2/verses?chapter=3'))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      verses: [{ number: 1, arabic: 'الٓمٓ', translationHtml: 'Alif Lam Mim' }],
      translationName: 'M.A.S. Abdel Haleem',
      nextPage: 2,
    })
  })
  it('returns chapter content with the allowed browser origin', async () => {
    mockUpstreamChapters()

    const response = await buildQuranHandler()(buildQuranRequest())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ chapters: [{ id: 1 }] })
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  })
})

describe('Quran API recovery and request contracts', () => {
  it.each([
    { reason: 'the payload is null', payload: null },
    { reason: 'the token fields are missing', payload: {} },
    {
      reason: 'the access token is empty',
      payload: { access_token: '', expires_in: 3600 },
    },
    {
      reason: 'the access token is not text',
      payload: { access_token: 42, expires_in: 3600 },
    },
    {
      reason: 'the token lifetime is missing',
      payload: { access_token: 'private-token' },
    },
    {
      reason: 'the token lifetime is zero',
      payload: { access_token: 'private-token', expires_in: 0 },
    },
    {
      reason: 'the token lifetime is negative',
      payload: { access_token: 'private-token', expires_in: -1 },
    },
    {
      reason: 'the token lifetime is not numeric',
      payload: { access_token: 'private-token', expires_in: '3600' },
    },
  ])(
    'returns 502 without requesting content when $reason',
    async ({ payload }) => {
      let contentRequests = 0
      server.use(
        http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
          HttpResponse.json(payload),
        ),
        http.get(
          'https://apis-prelive.quran.foundation/content/api/v4/chapters',
          () => {
            contentRequests++
            return HttpResponse.json({ chapters: [] })
          },
        ),
      )
      const response = await buildQuranHandler()(buildQuranRequest())
      expect(response.status).toBe(502)
      expect(await response.json()).toEqual({
        error: 'Quran content is temporarily unavailable. Please try again.',
      })
      expect(contentRequests).toBe(0)
    },
  )

  it('returns 502 without requesting content when a token-shaped response has status 503', async () => {
    let contentRequests = 0

    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
        HttpResponse.json(
          { access_token: 'unusable-token', expires_in: 3600 },
          { status: 503 },
        ),
      ),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () => {
          contentRequests++
          return HttpResponse.json({ chapters: [{ id: 1 }] })
        },
      ),
    )
    const handler = buildQuranHandler()

    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({
      error: 'Quran content is temporarily unavailable. Please try again.',
    })
    expect(contentRequests).toBe(0)
  })

  it('returns chapters on a later request after token acquisition fails', async () => {
    mockUpstreamChapters()
    server.use(
      http.post(
        'https://prelive-oauth2.quran.foundation/oauth2/token',
        () => new HttpResponse('private auth failure', { status: 500 }),
      ),
    )
    const handler = buildQuranHandler()
    const failed = await handler(buildQuranRequest())
    expect(failed.status).toBe(502)
    expect(await failed.json()).toEqual({
      error: 'Quran content is temporarily unavailable. Please try again.',
    })
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
        HttpResponse.json({ access_token: 'private-token', expires_in: 3600 }),
      ),
    )
    const recovered = await handler(buildQuranRequest())
    expect(recovered.status).toBe(200)
    expect(await recovered.json()).toEqual({ chapters: [{ id: 1 }] })
  })

  it('retries rejected content with a fresh token and returns the recovered content', async () => {
    let tokens = 0
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () => {
        tokens++
        return HttpResponse.json({
          access_token: tokens === 1 ? 'stale-token' : 'fresh-token',
          expires_in: 3600,
        })
      }),
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        ({ request }) =>
          request.headers.get('x-auth-token') === 'fresh-token'
            ? HttpResponse.json({ chapters: [{ id: 2 }] })
            : new HttpResponse(null, { status: 401 }),
      ),
    )
    const response = await buildQuranHandler()(buildQuranRequest())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ chapters: [{ id: 2 }] })
    expect(tokens).toBe(2)
  })

  it('forwards the requested verse page with bounded page size and translation', async () => {
    mockUpstreamChapters()
    let requestedUrl: URL | undefined
    const content = {
      verses: [{ verse_number: 41 }],
      pagination: { next_page: 4 },
    }
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/2',
        ({ request }) => {
          requestedUrl = new URL(request.url)
          return HttpResponse.json(content)
        },
      ),
    )
    const response = await buildQuranHandler()(
      buildQuranRequest('verses?chapter=2&page=3'),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(content)
    expect(Object.fromEntries(requestedUrl?.searchParams ?? [])).toEqual({
      fields: 'text_uthmani',
      translations: '85',
      per_page: '20',
      page: '3',
    })
  })

  it('returns 429 after 60 requests and accepts a new request at the next minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    mockUpstreamChapters()
    const handler = buildQuranHandler()
    for (let i = 0; i < 60; i++)
      expect((await handler(buildQuranRequest())).status).toBe(200)
    const limited = await handler(buildQuranRequest())
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('60')
    vi.setSystemTime(59_999)
    expect((await handler(buildQuranRequest())).status).toBe(429)
    vi.setSystemTime(60_000)
    expect((await handler(buildQuranRequest())).status).toBe(200)
  })
})

describe('Quran upstream response contracts', () => {
  it.each([429, 503])(
    'returns a generic content error for upstream HTTP %i',
    async (status) => {
      mockUpstreamChapters()
      server.use(
        http.get(
          'https://apis-prelive.quran.foundation/content/api/v4/chapters',
          () => new HttpResponse('private upstream detail', { status }),
        ),
      )
      const response = await buildQuranHandler()(buildQuranRequest())
      expect(response.status).toBe(status === 429 ? 429 : 502)
      expect(await response.json()).toEqual({
        error: 'Quran content is temporarily unavailable. Please try again.',
      })
    },
  )

  it('returns 502 with a generic error for non-JSON upstream content', async () => {
    mockUpstreamChapters()
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () => new HttpResponse('invalid private content'),
      ),
    )
    const response = await buildQuranHandler()(buildQuranRequest())
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({
      error: 'Quran content is temporarily unavailable. Please try again.',
    })
  })

  it('returns 403 for a legacy request with no Origin header', async () => {
    const response = await buildQuranHandler()(
      new Request('https://example.com/functions/v1/quran-reader/chapters'),
    )
    expect(response.status).toBe(403)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})

describe('Quran v2 owned contract', () => {
  it('returns chapters to a server caller without granting browser origin access', async () => {
    mockUpstreamChapters()
    const chapter = buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () => HttpResponse.json({ chapters: [chapter] }),
      ),
    )
    const handler = buildQuranHandler()
    const url = buildQuranRequest('v2/chapters').url
    const response = await handler(new Request(url))

    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(response.headers.get('Vary')).toBe('Origin')
    expect(await response.json()).toEqual({
      chapters: [
        {
          id: chapter.id,
          name: chapter.name_simple,
          arabic: chapter.name_arabic,
          meaning: chapter.translated_name.name,
          verses: chapter.verses_count,
          place: 'Meccan',
        },
      ],
    })
  })

  it.each(['quran-reader', 'quran'])(
    'returns owned chapter metadata for the %s path',
    async (slug) => {
      mockUpstreamChapters()
      const chapter = buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })
      server.use(
        http.get(
          'https://apis-prelive.quran.foundation/content/api/v4/chapters',
          () => HttpResponse.json({ chapters: [chapter] }),
        ),
      )

      const response = await buildQuranHandler()(
        new Request(`https://example.com/functions/v1/${slug}/v2/chapters`, {
          headers: { Origin: origin },
        }),
      )

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        chapters: [
          {
            id: chapter.id,
            name: chapter.name_simple,
            arabic: chapter.name_arabic,
            meaning: chapter.translated_name.name,
            verses: chapter.verses_count,
            place: 'Meccan',
          },
        ],
      })
    },
  )

  it('returns owned chapter fields while preserving the legacy response', async () => {
    mockUpstreamChapters()
    const provider = {
      chapters: [
        {
          id: 1,
          name_simple: 'Al-Fatihah',
          name_arabic: 'الفاتحة',
          translated_name: { name: 'The Opening' },
          verses_count: 7,
          revelation_place: 'makkah',
          private_extra: 'not public',
        },
      ],
    }
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () => HttpResponse.json(provider),
      ),
    )
    const handler = buildQuranHandler()
    const response = await handler(buildQuranRequest('v2/chapters'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      chapters: [
        {
          id: 1,
          name: 'Al-Fatihah',
          arabic: 'الفاتحة',
          meaning: 'The Opening',
          verses: 7,
          place: 'Meccan',
        },
      ],
    })
    expect(await (await handler(buildQuranRequest())).json()).toEqual(provider)
  })
})

it('returns owned verse content and attribution without provider translation IDs', async () => {
  mockUpstreamChapters()
  const requestedPage = 2

  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/2',
      ({ request }) => {
        const { searchParams } = new URL(request.url)
        if (searchParams.get('page') !== String(requestedPage))
          return new HttpResponse(null, { status: 400 })

        return HttpResponse.json({
          verses: [
            {
              verse_number: 21,
              text_uthmani: 'نص',
              translations: [
                { resource_id: 999, text: 'Wrong translation' },
                { resource_id: 85, text: 'Translation<sup>1</sup>' },
              ],
            },
          ],
          pagination: { next_page: 3 },
        })
      },
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest(`v2/verses?chapter=2&page=${requestedPage}`),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    verses: [
      { number: 21, arabic: 'نص', translationHtml: 'Translation<sup>1</sup>' },
    ],
    translationName: 'M.A.S. Abdel Haleem',
    nextPage: 3,
  })
})

it('returns 502 when upstream verse pagination skips a page', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
      () =>
        HttpResponse.json({
          verses: [
            {
              verse_number: 1,
              text_uthmani: 'نص',
              translations: [{ resource_id: 85, text: 'Translation' }],
            },
          ],
          pagination: { next_page: 3 },
        }),
    ),
  )
  const response = await buildQuranHandler()(
    buildQuranRequest('v2/verses?chapter=1&page=1'),
  )
  expect(response.status).toBe(502)
  expect(await response.json()).toEqual({
    error: 'Quran content is temporarily unavailable. Please try again.',
  })
})

it.each([
  { reason: 'the provider chapter list is empty', payload: { chapters: [] } },
  {
    reason: 'provider chapter details are missing',
    payload: { chapters: [{ id: 1 }] },
  },
  {
    reason: 'the provider chapter number exceeds 114',
    payload: {
      chapters: [
        {
          id: 115,
          name_simple: 'Invalid',
          name_arabic: 'نص',
          translated_name: { name: 'Invalid' },
          verses_count: 7,
          revelation_place: 'makkah',
        },
      ],
    },
  },
])('returns 502 when $reason', async ({ payload }) => {
  mockUpstreamChapters()
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () => HttpResponse.json(payload),
    ),
  )
  const response = await buildQuranHandler()(buildQuranRequest('v2/chapters'))
  expect(response.status).toBe(502)
  expect(await response.json()).toEqual({
    error: 'Quran content is temporarily unavailable. Please try again.',
  })
})

it.each([
  { reason: 'the chapter is missing', path: 'verses' },
  { reason: 'the chapter is below one', path: 'verses?chapter=0' },
  { reason: 'the chapter exceeds 114', path: 'verses?chapter=115' },
  { reason: 'the verse page is below one', path: 'verses?chapter=1&page=0' },
  {
    reason: 'the verse page exceeds the supported limit',
    path: 'verses?chapter=1&page=16',
  },
  {
    reason: 'the chapter parameter is repeated',
    path: 'verses?chapter=1&chapter=2',
  },
  {
    reason: 'the page parameter is repeated',
    path: 'verses?chapter=1&page=1&page=2',
  },
  {
    reason: 'a verse query parameter is unsupported',
    path: 'verses?chapter=1&extra=1',
  },
  {
    reason: 'a chapter query parameter is unsupported',
    path: 'chapters?extra=1',
  },
])('returns 400 for a v2 request when $reason', async ({ path }) => {
  expect(
    (await buildQuranHandler()(buildQuranRequest(`v2/${path}`))).status,
  ).toBe(400)
})
