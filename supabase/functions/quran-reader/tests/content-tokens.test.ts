import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
  origin,
} from './test-utils/content-requests'
import { buildProviderChapter } from './test-utils/search-chapters'
import { buildProviderVerseResponse } from './test-utils/verse-word-requests'

function buildChapterContent(id = 1) {
  return { chapters: [buildProviderChapter(id, 'Chapter', { verseCount: 7 })] }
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
          ? HttpResponse.json(buildChapterContent())
          : new HttpResponse(null, { status: 401 }),
    ),
  )

  return { handler: buildQuranHandler(), tokenCount: () => tokens }
}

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
    ).toMatchObject([{ items: [{ id: 1 }] }, { items: [{ id: 1 }] }])
    expect(tokenCount()).toBe(1)
  })

  it('returns both catalogues without logging a failure after one token refresh', async () => {
    const log = vi.spyOn(console, 'error')
    onTestFinished(() => log.mockRestore())

    const delayedRequestStarted = Promise.withResolvers<void>()
    const releaseDelayedRequest = Promise.withResolvers<void>()
    const chapterContent = buildChapterContent(2)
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
      expect(await refreshed.json()).toMatchObject({ items: [{ id: 2 }] })
    } finally {
      releaseDelayedRequest.resolve()
    }
    const recovered = await delayed

    expect(recovered.status).toBe(200)
    expect(await recovered.json()).toMatchObject({ items: [{ id: 2 }] })
    expect(staleRequests).toBe(2)
    expect(issuedTokens).toBe(2)
    expect(log).not.toHaveBeenCalled()
  })

  it('renews the token when less than 30 seconds remain', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    const { handler, tokenCount } = mockTokensAndBuildHandler()
    await handler(buildQuranRequest())

    vi.setSystemTime(3_570_001)
    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ items: [{ id: 1 }] })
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
    expect(await response.json()).toMatchObject({ items: [{ id: 1 }] })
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
    expect(await response.json()).toMatchObject({ items: [{ id: 1 }] })
    expect(tokenCount()).toBe(1)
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
    expect(await response.json()).toMatchObject({
      detail: 'Quran content is temporarily unavailable. Please try again.',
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

          return HttpResponse.json(buildChapterContent())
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
    expect(await response.json()).toMatchObject({
      detail: 'Quran content is temporarily unavailable. Please try again.',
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
        () => HttpResponse.json(buildProviderVerseResponse()),
      ),
    )

    const handle = buildQuranHandler()
    const controller = new AbortController()
    const cancelled = handle(
      new Request(
        buildQuranRequest(
          'v3/chapters/1/verses?include=words,grammar,lane,mufradat',
        ),
        {
          signal: controller.signal,
        },
      ),
    )

    try {
      await tokenStarted.promise
      const remaining = handle(
        buildQuranRequest(
          'v3/chapters/1/verses?include=words,grammar,lane,mufradat',
        ),
      )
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
      expect(await response.json()).toMatchObject({
        detail: 'Quran content is temporarily unavailable. Please try again.',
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
          return HttpResponse.json(buildChapterContent())
        },
      ),
    )
    const handler = buildQuranHandler()

    const response = await handler(buildQuranRequest())

    expect(response.status).toBe(502)
    expect(await response.json()).toMatchObject({
      detail: 'Quran content is temporarily unavailable. Please try again.',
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
    expect(await failed.json()).toMatchObject({
      detail: 'Quran content is temporarily unavailable. Please try again.',
    })
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
        HttpResponse.json({ access_token: 'private-token', expires_in: 3600 }),
      ),
    )
    const recovered = await handler(buildQuranRequest())
    expect(recovered.status).toBe(200)
    expect(await recovered.json()).toMatchObject({ items: [{ id: 1 }] })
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
            ? HttpResponse.json(buildChapterContent(2))
            : new HttpResponse(null, { status: 401 }),
      ),
    )
    const response = await buildQuranHandler()(buildQuranRequest())
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ items: [{ id: 2 }] })
    expect(tokens).toBe(2)
  })
})
