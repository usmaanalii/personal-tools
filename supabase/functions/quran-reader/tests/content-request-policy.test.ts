import { describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import {
  assertDocumentedResponse,
  getDocumentedOperation,
} from '../../tests/openapi.ts'
import { createQuranHandler } from '../handler'
import { createReaderHandler } from '../reader-http'
import { resolveQuranCredentials } from '../environment.ts'
import { resolveQuranOrigins } from '../../_shared/quran-foundation/origins.ts'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
  origin,
} from './test-utils/content-requests'
import { buildProviderChapter } from './test-utils/search-chapters'

it.each([
  { mismatch: 'position', position: 2, arabic: 'بِسْمِ' },
  { mismatch: 'spelling', position: 1, arabic: 'رَحْمَة' },
])(
  'returns 404 when a standalone word source contradicts the requested $mismatch',
  async ({ position, arabic }) => {
    const handler = createReaderHandler({
      origins: [origin],
      readWord: async ({ chapter, verse }) => ({
        chapter,
        verse,
        position,
        arabic,
        meaning: null,
        transliteration: null,
      }),
    })

    const request = buildQuranRequest(
      'v3/chapters/1/verses/1/words/1?arabic=بِسْمِ',
    )

    const response = await handler(request)
    const body: unknown = await response.json()

    expect(response.status).toBe(404)
    expect(body).toMatchObject({ code: 'OCCURRENCE_NOT_FOUND' })
    assertDocumentedResponse(request, response, body)
  },
)

it('returns OCCURRENCE_NOT_FOUND when the provider cannot find the verse for a word', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_key/1:1',
      () => new HttpResponse(null, { status: 404 }),
    ),
  )

  const request = buildQuranRequest('v3/chapters/1/verses/1/words/1')

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(404)
  expect(body).toMatchObject({ code: 'OCCURRENCE_NOT_FOUND' })
  assertDocumentedResponse(request, response, body)
})

it('returns 400 for the retired v2 chapter catalogue', async () => {
  mockUpstreamChapters()
  const handler = buildQuranHandler()

  const response = await handler(buildQuranRequest('v2/chapters'))

  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: 'Invalid content request.' })
})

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
  const preflight = buildQuranRequest('v3/chapters', { method: 'OPTIONS' })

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

describe('Quran content proxy', () => {
  it.each([
    {
      reason: 'the client sends POST to a read-only route',
      path: 'v3/chapters',
      method: 'POST',
      status: 405,
      detail: 'Method not allowed.',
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
      path: 'v3/chapters/115/verses',
      method: 'GET',
      status: 400,
      detail: 'Invalid chapter, page or include.',
    },
    {
      reason: 'the verse page has more than two digits',
      path: 'v3/chapters/1/verses?page=999',
      method: 'GET',
      status: 400,
      detail: 'Invalid chapter, page or include.',
    },
    {
      reason: 'a query parameter is unsupported',
      path: 'v3/chapters?url=https://untrusted.example',
      method: 'GET',
      status: 400,
      detail: 'The chapter catalogue accepts no query parameters.',
    },
  ])(
    'returns HTTP $status when $reason',
    async ({ path, method, status, error, detail }) => {
      const response = await buildQuranHandler()(
        buildQuranRequest(path, { method }),
      )

      expect(response.status).toBe(status)
      expect(await response.json()).toMatchObject(
        error ? { error } : { detail },
      )
    },
  )

  it('rejects an untrusted origin without exposing content or allowing CORS', async () => {
    const response = await buildQuranHandler()(
      buildQuranRequest('v3/chapters', {
        requestOrigin: 'https://untrusted.example',
      }),
    )

    expect(response.status).toBe(403)
    expect(response.headers.has('X-Request-Id')).toBe(false)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(await response.json()).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' })
  })

  it('allows a read-only preflight from a trusted origin', async () => {
    const response = await buildQuranHandler()(
      buildQuranRequest('v3/chapters', { method: 'OPTIONS' }),
    )

    expect(response.status).toBe(204)
    expect(response.headers.has('X-Request-Id')).toBe(false)
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe(
      'apikey, content-type',
    )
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
    expect(await response.json()).toMatchObject({ code: 'CONTENT_UNAVAILABLE' })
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
    expect(await response.json()).toMatchObject({ code: 'CONTENT_UNAVAILABLE' })
  })
})

describe('Quran API recovery and request contracts', () => {
  it('allows 60 search attempts before 429 when no reading routes are configured', async () => {
    const handler = createReaderHandler({
      origins: [origin],
      search: async () => ({
        status: 'ready',
        results: [],
        nextPage: null,
        coverage: 'complete',
      }),
    })

    const search = () =>
      handler(buildQuranRequest('v3/search?query=mercy&language=english'))

    const responses = await Promise.all(Array.from({ length: 60 }, search))
    const limited = await search()

    expect(responses.every((response) => response.status === 200)).toBe(true)
    expect(limited.status).toBe(429)
  })

  it('limits search after 58 attempts, admits two reading requests and resets both limits next minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    const handler = createReaderHandler({
      origins: [origin],
      readChapters: async () => [
        {
          id: 1,
          name: 'Al-Fatihah',
          arabic: 'الفاتحة',
          meaning: 'Opening',
          place: 'Meccan',
          verses: 7,
        },
      ],
      readVersePage: async () => ({
        verses: [{ number: 1, arabic: 'بِسْمِ', translationHtml: 'In the name' }],
        translationName: 'Fixture',
        nextPage: null,
      }),
    })

    const search = () =>
      handler(buildQuranRequest('v3/search?query=mercy&language=invalid'))
    const request = buildQuranRequest()
    const verse = () => handler(buildQuranRequest('v3/chapters/1/verses'))

    for (let i = 0; i < 58; i++) expect((await search()).status).toBe(400)

    const rejected = await search()
    const chapter = await handler(request)
    const page = await verse()
    const limited = await handler(request)

    expect(rejected.status).toBe(429)
    expect(rejected.headers.get('Retry-After')).toBe('60')
    expect(chapter.status).toBe(200)
    expect(page.status).toBe(200)
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('60')
    expect(limited.headers.get('Access-Control-Expose-Headers')).toBe(
      'Retry-After, X-Request-Id',
    )
    expect(limited.headers.has('X-Request-Id')).toBe(true)
    assertDocumentedResponse(request, limited, await limited.json())

    vi.setSystemTime(59_999)
    expect((await handler(buildQuranRequest())).status).toBe(429)

    vi.setSystemTime(60_000)
    expect((await search()).status).toBe(400)
    expect((await handler(buildQuranRequest())).status).toBe(200)
  })
})

it.each([
  'v3/chapters/1/verses',
  'v3/chapters/1/verses/1/words/1',
  'v3/search?query=mercy&language=english',
  'v3/word-root-coverage?mode=root&query=كتب',
  'v3/dictionaries/lane/entries?root=كتب',
  'v3/dictionaries/mufradat/entries?root=كتب',
])(
  'documents the Origin requirement and returns 403 without it for %s',
  async (path) => {
    const request = new Request(buildQuranRequest(path).url)

    const response = await buildQuranHandler()(request)

    expect(response.status).toBe(403)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(getDocumentedOperation(request).description).toContain(
      'An allowed Origin header is required.',
    )
    assertDocumentedResponse(request, response, await response.json())
  },
)

describe('Quran Reader chapter catalogue', () => {
  it('returns 403 for a chapter preflight without Origin', async () => {
    const request = new Request(buildQuranRequest().url, { method: 'OPTIONS' })

    const response = await buildQuranHandler()(request)

    expect(response.status).toBe(403)
    expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false)
  })

  it('documents and serves server chapter reads without granting CORS', async () => {
    mockUpstreamChapters()
    const chapter = buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })

    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/chapters',
        () => HttpResponse.json({ chapters: [chapter] }),
      ),
    )

    const handler = buildQuranHandler()
    const request = new Request(buildQuranRequest('v3/chapters').url)

    const response = await handler(request)

    expect(response.status).toBe(200)
    expect(getDocumentedOperation(request).description).toContain(
      'Server requests can omit Origin.',
    )
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(response.headers.get('Vary')).toBe('Origin')
    expect(await response.json()).toEqual({
      items: [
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

  it.each(['/functions/v1/quran-reader', '/quran-reader'])(
    'returns owned chapter metadata under %s',
    async (prefix) => {
      mockUpstreamChapters()
      const chapter = buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })
      server.use(
        http.get(
          'https://apis-prelive.quran.foundation/content/api/v4/chapters',
          () => HttpResponse.json({ chapters: [chapter] }),
        ),
      )

      const response = await buildQuranHandler()(
        new Request(`https://example.com${prefix}/v3/chapters`, {
          headers: { Origin: origin },
        }),
      )

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        items: [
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
})

it.each([
  { reason: 'the chapter is missing', path: 'chapters//verses' },
  { reason: 'the chapter is below one', path: 'chapters/0/verses' },
  { reason: 'the chapter exceeds 114', path: 'chapters/115/verses' },
  { reason: 'the verse page is below one', path: 'chapters/1/verses?page=0' },
  {
    reason: 'the verse page exceeds the supported limit',
    path: 'chapters/1/verses?page=16',
  },
  {
    reason: 'the page parameter is repeated',
    path: 'chapters/1/verses?page=1&page=2',
  },
  {
    reason: 'a verse query parameter is unsupported',
    path: 'chapters/1/verses?extra=1',
  },
  {
    reason: 'a chapter query parameter is unsupported',
    path: 'chapters?extra=1',
  },
])('returns 400 for a v3 request when $reason', async ({ path }) => {
  expect(
    (await buildQuranHandler()(buildQuranRequest(`v3/${path}`))).status,
  ).toBe(400)
})

it('rejects a nonnumeric retry delay when checking a documented chapter response', async () => {
  const request = buildQuranRequest()
  const body = {
    type: 'about:blank',
    title: 'Rate limited',
    status: 429,
    code: 'RATE_LIMITED',
    detail: 'Try again later.',
  }

  const response = Response.json(body, {
    status: 429,
    headers: {
      'content-type': 'application/problem+json',
      'x-request-id': crypto.randomUUID(),
      'retry-after': 'eventually',
    },
  })

  expect(() => assertDocumentedResponse(request, response, body)).toThrow(
    /Retry-After/,
  )
})
