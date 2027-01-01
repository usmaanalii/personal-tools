import { expect, it, onTestFinished, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
} from './test-utils/content-requests'

const chaptersUrl =
  'https://apis-prelive.quran.foundation/content/api/v4/chapters'

function captureFailures() {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})

  onTestFinished(() => log.mockRestore())

  return log.mock.calls
}

it('returns a traceable 503 even when the console fails', async () => {
  const log = vi.spyOn(console, 'error').mockImplementationOnce(() => {
    throw new Error('console unavailable')
  })

  onTestFinished(() => log.mockRestore())
  const handler = buildQuranHandler({ clientSecret: '' })

  const response = await handler(buildQuranRequest())

  expect(response.status).toBe(503)
  expect(response.headers.get('X-Request-Id')).toBeTruthy()
  expect(await response.json()).toMatchObject({ code: 'CONTENT_UNAVAILABLE' })
})

it('logs one bounded configuration failure with the request ID and deployed version', async () => {
  const calls = captureFailures()
  const handler = buildQuranHandler({
    clientSecret: '',
    deploymentId:
      'abcdefghijklmnopqrst_ae45bf40-0744-4e15-82d4-ed28a1c395e1_37',
  })

  const response = await handler(buildQuranRequest())

  expect(response.status).toBe(503)
  expect(calls).toEqual([[expect.any(String)]])
  const line = calls[0]?.[0]
  expect(new TextEncoder().encode(line).length).toBeLessThan(1000)
  expect(JSON.parse(line)).toEqual({
    requestId: response.headers.get('X-Request-Id'),
    operation: 'load-chapters',
    cause: 'server-configuration',
    elapsedMs: expect.any(Number),
    functionVersion: 37,
  })
})

it('pairs overlapping schema and final credential failures with their own response IDs', async () => {
  const calls = captureFailures()
  const handler = buildQuranHandler({ deploymentId: 'private-marker' })
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  mockUpstreamChapters()
  server.use(
    http.get(
      chaptersUrl,
      async () => {
        started.resolve()
        await release.promise

        return HttpResponse.json({ chapters: ['private-marker'] })
      },
      { once: true },
    ),
    http.get(chaptersUrl, () =>
      HttpResponse.text('private-token', { status: 401 }),
    ),
  )

  const first = handler(buildQuranRequest())
  await started.promise
  const rejected = await handler(buildQuranRequest())
  release.resolve()
  const malformed = await first

  expect([rejected.status, malformed.status]).toEqual([502, 502])
  expect(calls.map(([line]) => JSON.parse(line))).toEqual(
    [
      { response: rejected, cause: 'provider-credentials' },
      { response: malformed, cause: 'schema' },
    ].map(({ response, cause }) => ({
      requestId: response.headers.get('X-Request-Id'),
      operation: 'load-chapters',
      cause,
      elapsedMs: expect.any(Number),
      functionVersion: null,
    })),
  )
})

it.each([
  [401, 'provider-credentials'],
  [429, 'rate-limit'],
  [500, 'http'],
  [200, 'schema'],
])(
  'logs one token endpoint failure for HTTP %i as %s',
  async (status, cause) => {
    const calls = captureFailures()
    server.use(
      http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
        HttpResponse.text('private-marker', { status }),
      ),
    )

    const response = await buildQuranHandler()(buildQuranRequest())

    expect(response.status).toBe(502)
    expect(calls).toEqual([[expect.any(String)]])
    expect(JSON.parse(calls[0]?.[0])).toMatchObject({
      requestId: response.headers.get('X-Request-Id'),
      cause,
    })
    expect(JSON.stringify(calls)).not.toContain('private-marker')
  },
)

it('logs the chapter deadline when the shared token arrives too late', async () => {
  const calls = captureFailures()
  const handler = buildQuranHandler({ timeoutMs: 25 })
  const release = Promise.withResolvers<void>()
  server.use(
    http.post(
      'https://prelive-oauth2.quran.foundation/oauth2/token',
      async () => {
        await release.promise

        return HttpResponse.error()
      },
    ),
  )

  const response = await handler(buildQuranRequest())
  release.resolve()

  expect(response.status).toBe(502)
  expect(calls).toEqual([[expect.any(String)]])
  expect(JSON.parse(calls[0]?.[0])).toMatchObject({
    requestId: response.headers.get('X-Request-Id'),
    cause: 'deadline',
  })
})
