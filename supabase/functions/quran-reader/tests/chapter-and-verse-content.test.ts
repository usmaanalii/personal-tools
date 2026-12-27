import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import {
  assertDocumentedResponse,
  getDocumentedOperation,
} from '../../tests/openapi.ts'
import { createQuranHandler } from '../handler'
import { buildProviderChapter } from './test-utils/search-chapters'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
  origin,
} from './test-utils/content-requests'
import {
  buildProviderVerseResponse,
  mockProviderAndRequestVerses,
} from './test-utils/verse-word-requests'

describe('Quran content proxy', () => {
  it('returns 400 for four retired Reader paths without provider credentials', async () => {
    const handle = buildQuranHandler({ clientId: '', clientSecret: '' })
    const paths = [
      'chapters',
      'verses?chapter=1',
      'v2/dictionary?root=كتب',
      'v2/mufradat?root=رحم',
    ]

    const responses = await Promise.all(
      paths.map((path) => handle(buildQuranRequest(path))),
    )

    expect(responses.map(({ status }) => status)).toEqual([400, 400, 400, 400])
  })

  it.each([
    'v2/chapters',
    'v2/verses?chapter=1',
    'v2/word-details?chapter=1&verse=1&position=1',
    'v2/search?query=mercy&language=english',
    'v2/coverage/lookup?mode=root&query=كتب',
    'v2/dictionary/entries?root=كتب',
    'v2/mufradat/entries?root=رحم',
  ])('returns 400 for the retired route %s', async (path) => {
    const response = await buildQuranHandler()(buildQuranRequest(path))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Invalid content request.' })
  })

  it.each([
    { route: 'v3/chapters', upstream: 'chapters' },
    {
      route: 'v3/chapters/1/verses?include=words,grammar,lane,mufradat',
      upstream: 'verses/by_chapter/1',
    },
  ])(
    'returns 502 and aborts the provider request when the reader cancels $route',
    async ({ route, upstream }) => {
      mockUpstreamChapters()
      const started = Promise.withResolvers<AbortSignal>()
      const release = Promise.withResolvers<void>()

      server.use(
        http.get(
          `https://apis-prelive.quran.foundation/content/api/v4/${upstream}`,
          async ({ request }) => {
            started.resolve(request.signal)
            await release.promise

            if (upstream === 'chapters')
              return HttpResponse.json({
                chapters: [
                  buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 }),
                ],
              })

            return HttpResponse.json(buildProviderVerseResponse())
          },
        ),
      )

      const controller = new AbortController()
      const pending = buildQuranHandler()(
        new Request(buildQuranRequest(route), { signal: controller.signal }),
      )
      const upstreamSignal = await started.promise

      controller.abort()
      release.resolve()
      const response = await pending

      expect(upstreamSignal.aborted).toBe(true)
      expect(response.status).toBe(502)
    },
  )

  it('requests English translation 85 in pre-live', async () => {
    mockUpstreamChapters()
    let translationId = ''
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
        ({ request }) => {
          translationId =
            new URL(request.url).searchParams.get('translations') ?? ''
          return HttpResponse.json(buildProviderVerseResponse())
        },
      ),
    )
    expect(
      (
        await buildQuranHandler()(
          buildQuranRequest(
            'v3/chapters/1/verses?include=words,grammar,lane,mufradat',
          ),
        )
      ).status,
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
    const response = await handler(
      buildQuranRequest(
        'v3/chapters/3/verses?include=words,grammar,lane,mufradat',
      ),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      chapter: 3,
      items: [{ number: 1, arabic: 'الٓمٓ', translation: 'Alif Lam Mim' }],
      translationName: 'M.A.S. Abdel Haleem',
      nextPage: 2,
    })
  })

  it('returns chapter content with the allowed browser origin', async () => {
    mockUpstreamChapters()

    const response = await buildQuranHandler()(buildQuranRequest())

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ items: [{ id: 1 }] })
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  })
})

describe('Quran API recovery and request contracts', () => {
  it('forwards the requested verse page with bounded page size and translation', async () => {
    mockUpstreamChapters()
    let requestedUrl: URL | undefined
    const content = {
      verses: [
        {
          verse_number: 41,
          text_uthmani: 'نص',
          translations: [{ resource_id: 85, text: 'Translation' }],
        },
      ],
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
      buildQuranRequest(
        'v3/chapters/2/verses?include=words,grammar,lane,mufradat&page=3',
      ),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      items: [{ number: 41 }],
      nextPage: 4,
    })
    expect(Object.fromEntries(requestedUrl?.searchParams ?? [])).toEqual({
      fields: 'text_uthmani',
      translations: '85',
      per_page: '20',
      page: '3',
      words: 'true',
      word_fields: 'text_uthmani',
      language: 'en',
    })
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
      expect(await response.json()).toMatchObject({
        detail: 'Quran content is temporarily unavailable. Please try again.',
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
    expect(await response.json()).toMatchObject({
      detail: 'Quran content is temporarily unavailable. Please try again.',
    })
  })
})

describe('Quran Reader chapter contract', () => {
  it('returns only the owned chapter fields', async () => {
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
    const request = buildQuranRequest('v3/chapters')

    const response = await handler(request)
    const body: unknown = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({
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
    })
    expect(getDocumentedOperation(request).security).toEqual([])
    assertDocumentedResponse(request, response, body)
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
    buildQuranRequest(
      `v3/chapters/2/verses?include=words,grammar,lane,mufradat&page=${requestedPage}`,
    ),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    chapter: 2,
    items: [{ number: 21, arabic: 'نص', translation: 'Translation' }],
    translationName: 'M.A.S. Abdel Haleem',
    nextPage: 3,
  })
})

it('returns 502 when the provider identifies a verse from a different chapter', async () => {
  const page = buildProviderVerseResponse()
  const verses = page.verses.map((verse) => ({ ...verse, verse_key: '2:1' }))

  const response = await mockProviderAndRequestVerses({ ...page, verses })

  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' })
})

it('returns 502 when the provider reports a different current page', async () => {
  const page = buildProviderVerseResponse()

  const response = await mockProviderAndRequestVerses({
    ...page,
    pagination: { ...page.pagination, current_page: 2 },
  })

  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' })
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
    buildQuranRequest(
      'v3/chapters/1/verses?include=words,grammar,lane,mufradat&page=1',
    ),
  )
  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({
    detail: 'Quran content is temporarily unavailable. Please try again.',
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
  const response = await buildQuranHandler()(buildQuranRequest('v3/chapters'))
  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({
    detail: 'Quran content is temporarily unavailable. Please try again.',
  })
})
