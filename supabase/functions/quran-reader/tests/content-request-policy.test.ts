import { describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import { resolveQuranCredentials } from '../environment.ts'
import { resolveQuranOrigins } from '../../_shared/quran-foundation/origins.ts'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
  origin,
} from './test-utils/content-requests'
import { buildProviderChapter } from './test-utils/search-chapters'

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
  const preflight = buildQuranRequest('v2/chapters', { method: 'OPTIONS' })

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
      path: 'v2/chapters',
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
      path: 'v2/verses?chapter=115',
      method: 'GET',
      status: 400,
      error: 'Invalid chapter or page.',
    },
    {
      reason: 'the verse page has more than two digits',
      path: 'v2/verses?chapter=1&page=999',
      method: 'GET',
      status: 400,
      error: 'Invalid chapter or page.',
    },
    {
      reason: 'a query parameter is unsupported',
      path: 'v2/chapters?url=https://untrusted.example',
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
      buildQuranRequest('v2/chapters', {
        requestOrigin: 'https://untrusted.example',
      }),
    )

    expect(response.status).toBe(403)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(await response.text()).toBe('')
  })

  it('allows a read-only preflight from a trusted origin', async () => {
    const response = await buildQuranHandler()(
      buildQuranRequest('v2/chapters', { method: 'OPTIONS' }),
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
})

describe('Quran API recovery and request contracts', () => {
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
  it('returns 403 for a verse request with no Origin header', async () => {
    const response = await buildQuranHandler()(
      new Request(buildQuranRequest('v2/verses?chapter=1').url),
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
