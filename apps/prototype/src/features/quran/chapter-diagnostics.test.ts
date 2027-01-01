import { buildProblemResponse } from '@scratch-pages/api-contracts/error'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { chapterCatalogueEndpoint, server } from '../../test-server'
import { getChapters } from './quran-api'
import { createReaderClient } from './reader-client'
import { ChapterFailure } from './chapter-failure'
import { useChapters } from './use-chapters'

async function getFailureSummary(request = getChapters()) {
  const failure = await request.catch((error: unknown) => error)

  if (!(failure instanceof ChapterFailure)) throw failure

  if (!failure.diagnostic) throw new Error('Missing chapter diagnostic')

  return failure.diagnostic.summary
}

it('keeps the failed request diagnostic until retry and drops it on recovery', async () => {
  const requestId = crypto.randomUUID()
  server.use(
    http.get(
      chapterCatalogueEndpoint,
      () =>
        new HttpResponse(null, {
          status: 502,
          headers: { 'X-Request-Id': requestId },
        }),
      { once: true },
    ),
  )

  const { result } = renderHook(useChapters)

  await waitFor(() =>
    expect(result.current.state).toMatchObject({
      status: 'error',
      diagnostic: { summary: expect.stringContaining(`Request ${requestId}`) },
    }),
  )

  act(() => result.current.retry())

  expect(result.current.state.status).toBe('loading')
  expect(result.current.state).not.toHaveProperty('diagnostic')
  await waitFor(() => expect(result.current.state.status).toBe('ready'))
  expect(result.current.state).not.toHaveProperty('diagnostic')
})

it('returns chapters when local reference generation fails', async () => {
  const generate = vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(() => {
    throw new Error('private-marker')
  })

  onTestFinished(() => generate.mockRestore())

  const [first] = await getChapters()

  expect(first.id).toBe(1)
})

it('reports the readable 503 separately from an overlapping network failure', async () => {
  const requestId = crypto.randomUUID()
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()

  server.use(
    http.get(
      chapterCatalogueEndpoint,
      async () => {
        started.resolve()
        await release.promise

        return buildProblemResponse(
          {
            status: 503,
            code: 'CONTENT_UNAVAILABLE',
            title: 'Service Unavailable',
            detail: 'private-marker',
          },
          { 'X-Request-Id': requestId },
        )
      },
      { once: true },
    ),
    http.get(chapterCatalogueEndpoint, () => HttpResponse.error()),
  )

  const first = getChapters()
  await started.promise
  const second = await getFailureSummary()
  release.resolve()
  const response = await getFailureSummary(first)

  expect(response).toContain(
    `Operation load-chapters\nReason http\nStatus 503\nRequest ${requestId}\nProblem CONTENT_UNAVAILABLE\nMilestones started, requested, responded`,
  )
  expect(second).toContain(
    'Operation load-chapters\nReason no-response\nStatus unknown\nMilestones started, requested',
  )
  expect(second).not.toContain('Request ')
  expect(response).not.toContain('private-marker')
  const references = [response, second].map(
    (summary) => summary.match(/Reference ([a-f0-9-]{36})/)?.[1],
  )
  expect(references).toEqual([expect.any(String), expect.any(String)])
  expect(new Set(references).size).toBe(2)
})

it.each([
  [502, 'UPSTREAM_UNAVAILABLE', 'Problem UPSTREAM_UNAVAILABLE'],
  [429, 'RATE_LIMITED', 'Problem RATE_LIMITED'],
  [502, 'RATE_LIMITED', undefined],
  [503, 'PRIVATE_MARKER', undefined],
])(
  'reports %s with %s as %s and omits invalid request IDs',
  async (status, code, expected) => {
    server.use(
      http.get(chapterCatalogueEndpoint, () =>
        buildProblemResponse(
          { status, code, title: 'Failure', detail: 'private-marker' },
          { 'X-Request-Id': 'private-marker' },
        ),
      ),
    )

    const summary = await getFailureSummary()

    expect(summary).toContain(`Reason http\nStatus ${status}\n`)
    expect(summary.match(/^Problem .+$/m)?.[0]).toBe(expected)
    expect(summary).not.toMatch(/private.marker|Request /i)
  },
)

it('preserves an earlier caller cancellation even without client configuration', async () => {
  const client = createReaderClient(undefined)
  const reason = new DOMException('Left the reader', 'AbortError')

  const request = client.getChapters(AbortSignal.abort(reason))

  await expect(request).rejects.toBe(reason)
})

it('reports missing client configuration before requesting chapters', async () => {
  const client = createReaderClient(undefined)

  const summary = await getFailureSummary(client.getChapters())

  expect(summary).toContain(
    'Reason client-configuration\nStatus unknown\nMilestones started\n',
  )
})

it('reports JSON decoding failure with the successful response ID', async () => {
  const requestId = crypto.randomUUID()

  server.use(
    http.get(chapterCatalogueEndpoint, () =>
      HttpResponse.text('private-marker', {
        headers: { 'X-Request-Id': requestId },
      }),
    ),
  )

  const summary = await getFailureSummary()

  expect(summary).toContain(
    `Reason json\nStatus 200\nRequest ${requestId}\nMilestones started, requested, responded`,
  )
  expect(summary).not.toContain('private-marker')
})

it.each([
  { items: [{ name: 'private-marker' }], reason: 'schema' },
  { items: [], reason: 'empty' },
])(
  'reports $reason after decoding the chapter catalogue',
  async ({ items, reason }) => {
    server.use(
      http.get(chapterCatalogueEndpoint, () => HttpResponse.json({ items })),
    )

    const summary = await getFailureSummary()

    expect(summary).toContain(
      `Reason ${reason}\nStatus 200\nMilestones started, requested, responded, decoded`,
    )
    expect(summary).not.toContain('private-marker')
  },
)

it('reports an expired deadline without claiming to have made a request', async () => {
  const expired = AbortSignal.abort(new DOMException('Expired', 'TimeoutError'))

  const summary = await getFailureSummary(getChapters(expired))

  expect(summary).toContain(
    'Reason timeout\nStatus unknown\nMilestones started\n',
  )
})

it('reports a chapter deadline while the response is pending', async () => {
  const deadline = new AbortController()
  server.use(
    http.get(chapterCatalogueEndpoint, () => {
      deadline.abort(new DOMException('private-marker', 'TimeoutError'))

      return HttpResponse.error()
    }),
  )

  const summary = await getFailureSummary(getChapters(deadline.signal))

  expect(summary).toContain(
    'Reason timeout\nStatus unknown\nMilestones started, requested',
  )
  expect(summary).not.toContain('private-marker')
})
