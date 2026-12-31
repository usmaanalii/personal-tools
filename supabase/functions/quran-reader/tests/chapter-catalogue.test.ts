import { expect, it, onTestFinished, vi } from 'vitest'
import { z } from 'zod'
import { http, HttpResponse } from 'msw'
import { assertDocumentedResponse } from '../../tests/openapi.ts'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import { createReaderHandler } from '../reader-http'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
  origin,
} from './test-utils/content-requests'

it('serves a standalone chapter catalogue without provider credentials', async () => {
  const handler = createReaderHandler({
    origins: [origin],
    readChapters: async () => [
      {
        id: 2,
        name: 'Al-Baqarah',
        arabic: 'البقرة',
        meaning: 'The Cow',
        verses: 286,
        place: 'Medinan',
      },
    ],
  })

  const request = buildQuranRequest()

  const response = await handler(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(200)
  expect(body).toMatchObject({ items: [{ id: 2, name: 'Al-Baqarah' }] })
  assertDocumentedResponse(request, response, body)
})

it('exposes fresh server IDs for successful and invalid chapter reads', async () => {
  const handler = buildQuranHandler()
  const inbound = crypto.randomUUID()
  const request = buildQuranRequest()
  request.headers.set('X-Request-Id', inbound)
  mockUpstreamChapters()

  const responses = await Promise.all([
    handler(request),
    handler(buildQuranRequest('v3/chapters?invalid=1')),
  ])

  expect(responses.map((response) => response.status)).toEqual([200, 400])
  const ids = responses.map((response) =>
    z.uuidv4().parse(response.headers.get('X-Request-Id')),
  )
  expect(new Set([...ids, inbound]).size).toBe(3)

  for (const response of responses) {
    expect(response.headers.get('Access-Control-Expose-Headers')).toBe(
      'X-Request-Id',
    )
  }
})

it('serves owned Quran chapter items to a server caller', async () => {
  const chapter = {
    id: 1,
    name: 'Al-Fatihah',
    arabic: 'الفاتحة',
    meaning: 'The Opening',
    verses: 7,
    place: 'Meccan',
  }
  const request = new Request(
    'https://example.com/functions/v1/quran-reader/v3/chapters',
  )
  mockUpstreamChapters()
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () =>
        HttpResponse.json({
          chapters: [
            {
              id: chapter.id,
              name_simple: chapter.name,
              name_arabic: chapter.arabic,
              translated_name: { name: chapter.meaning },
              verses_count: chapter.verses,
              revelation_place: 'makkah',
              unpublished: 'provider metadata',
            },
          ],
        }),
    ),
  )

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json().catch(() => null)

  expect(response.status).toBe(200)
  expect(body).toEqual({ items: [chapter] })
  assertDocumentedResponse(request, response, body)
})

it('returns a 400 Problem Details response for chapter catalogue query parameters', async () => {
  const request = new Request(
    'https://example.com/functions/v1/quran-reader/v3/chapters?limit=1',
  )

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(400)
  expect(response.headers.get('content-type')).toBe('application/problem+json')
  expect(body).toMatchObject({
    type: 'about:blank',
    title: 'Bad Request',
    status: 400,
    code: 'INVALID_QUERY',
  })
  assertDocumentedResponse(request, response, body)
})

it('returns a safe 502 Problem Details response for malformed upstream chapters', async () => {
  const request = buildQuranRequest('v3/chapters')
  mockUpstreamChapters()
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      () => HttpResponse.json({ chapters: [{ id: 1 }] }),
    ),
  )

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(502)
  expect(body).toEqual({
    type: 'about:blank',
    title: 'Bad Gateway',
    status: 502,
    code: 'UPSTREAM_UNAVAILABLE',
    detail: 'Quran content is temporarily unavailable. Please try again.',
  })
  expect(response.headers.get('access-control-allow-origin')).toBe(origin)
  assertDocumentedResponse(request, response, body)
})

it('returns a 503 Problem Details response when chapter content is unconfigured', async () => {
  const request = buildQuranRequest('v3/chapters')
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: 'prelive',
    origins: [origin],
  })

  const response = await handler(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(503)
  expect(body).toMatchObject({ status: 503, code: 'CONTENT_UNAVAILABLE' })
  assertDocumentedResponse(request, response, body)
})

it('returns a 429 Problem Details response with a retry delay when the reader budget is exhausted', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})

  onTestFinished(() => log.mockRestore())
  const request = buildQuranRequest('v3/chapters')
  const handler = buildQuranHandler()
  mockUpstreamChapters()

  for (const _ of Array.from({ length: 60 })) {
    await handler(request)
  }
  const response = await handler(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(429)
  expect(response.headers.get('retry-after')).toBe('60')
  expect(body).toMatchObject({ status: 429, code: 'RATE_LIMITED' })
  expect(log).toHaveBeenCalledTimes(1)
  expect(JSON.parse(log.mock.calls[0]?.[0])).toMatchObject({
    requestId: response.headers.get('X-Request-Id'),
    cause: 'rate-limit',
  })
  assertDocumentedResponse(request, response, body)
})

it('returns a 405 Problem Details response and allowed methods for a chapter catalogue POST', async () => {
  const request = buildQuranRequest('v3/chapters', { method: 'POST' })

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(405)
  expect(response.headers.get('allow')).toBe('GET, OPTIONS')
  expect(response.headers.get('content-type')).toBe('application/problem+json')
  expect(body).toMatchObject({ status: 405, code: 'METHOD_NOT_ALLOWED' })
})

it('returns a 403 Problem Details response without granting CORS to a disallowed origin', async () => {
  const request = buildQuranRequest('v3/chapters', {
    requestOrigin: 'https://unapproved.example',
  })

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(403)
  expect(response.headers.has('access-control-allow-origin')).toBe(false)
  expect(body).toMatchObject({ status: 403, code: 'ORIGIN_NOT_ALLOWED' })
  assertDocumentedResponse(request, response, body)
})
