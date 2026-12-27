import { readDocumentedJson } from '../../tests/openapi.ts'
import { delay, http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { mushafPageSchema } from '../../../../packages/api-contracts/src/quran-com-mushaf.ts'
import { createMushafReadHandler } from '../read.ts'
import { server } from '../../tests/server'

const databaseUrl = 'https://db.example'
const appOrigin = 'https://prototype.example'
const base = 'https://edge.example/functions/v1/mushaf-reader'
const endpoint = `${base}/pages/1`
const store = `${databaseUrl}/rest/v1/rpc/quran_mushaf_read_page`

function buildReadFixture(timeoutMs?: number) {
  const page = mushafPageSchema.parse({
    number: 1,
    fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
    lines: [
      {
        number: 2,
        tokens: [
          { kind: 'word', reference: '1:1:1', glyph: 'X', arabic: 'بِسْمِ' },
        ],
      },
    ],
  })
  const handle = createMushafReadHandler({
    databaseUrl,
    serviceKey: 'fixture-key',
    origins: [appOrigin],
    ...(timeoutMs !== undefined && { timeoutMs }),
  })

  return { handle, page }
}

it('cancels the page read and returns 503 when the caller disconnects', async () => {
  const { handle, page } = buildReadFixture()
  const started = Promise.withResolvers<AbortSignal>()
  const release = Promise.withResolvers<void>()
  const controller = new AbortController()

  server.use(
    http.get(store, async ({ request }) => {
      started.resolve(request.signal)
      await release.promise

      return HttpResponse.json({
        page,
        last_synced_at: new Date().toISOString(),
      })
    }),
  )

  const pending = handle(
    new Request(endpoint, {
      headers: { Origin: appOrigin },
      signal: controller.signal,
    }),
  )

  const upstream = await started.promise
  controller.abort()
  release.resolve()
  const response = await pending

  expect(upstream.aborted).toBe(true)
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({
    error: 'Mushaf page 1 is unavailable.',
  })
})

it('returns 503 instead of a late publication after the read deadline', async () => {
  const { handle, page } = buildReadFixture(25)

  server.use(
    http.get(store, async () => {
      await delay(100)

      return HttpResponse.json({
        page,
        last_synced_at: new Date().toISOString(),
      })
    }),
  )

  const response = await handle(
    new Request(endpoint, { headers: { Origin: appOrigin } }),
  )

  expect(response.status).toBe(503)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.json()).toEqual({
    error: 'Mushaf page 1 is unavailable.',
  })
})

it.each(['quran-mushaf', 'quran-com-mushaf'])(
  'returns 404 without redirecting numbered pages under the retired %s URL',
  async (slug) => {
    const { handle } = buildReadFixture()
    const request = new Request(
      `https://edge.example/functions/v1/${slug}/pages/1`,
      {
        headers: { Origin: appOrigin },
      },
    )

    const response = await handle(request)

    expect(response.status).toBe(404)
    expect(response.headers.has('Location')).toBe(false)
  },
)

it('returns 404 for the retired first-page path', async () => {
  const { handle, page } = buildReadFixture()

  server.use(
    http.get(`${databaseUrl}/rest/v1/quran_mushaf_page_one`, () =>
      HttpResponse.json({ page, last_synced_at: new Date().toISOString() }),
    ),
  )

  const response = await handle(
    new Request(`${base}/page-1`, { headers: { Origin: appOrigin } }),
  )

  expect(response.status).toBe(404)
})

it.each([1, 604])(
  'returns numbered page %i with CORS and no-store headers and omits the sync checkpoint',
  async (number) => {
    const { handle, page } = buildReadFixture()
    const requested = { ...page, number }

    server.use(
      http.get(store, ({ request }) => {
        const requestedNumber = new URL(request.url).searchParams.get(
          'page_number',
        )

        return HttpResponse.json({
          page: { ...requested, number: Number(requestedNumber) },
          last_synced_at: new Date().toISOString(),
          checkpoint: 'private-checkpoint',
        })
      }),
    )

    const request = new Request(`${base}/pages/${number}`, {
      headers: { Origin: appOrigin },
    })

    const response = await handle(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(appOrigin)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await readDocumentedJson(request, response)).toEqual(requested)
  },
)

it('rejects a request outside the configured Prototype origins', async () => {
  const { handle } = buildReadFixture()

  const response = await handle(
    new Request(endpoint, { headers: { Origin: 'https://other.example' } }),
  )

  expect(response.status).toBe(403)
  expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false)
})

it('returns 503 with the requested page number when storage supplies a different page', async () => {
  const { handle, page } = buildReadFixture()

  server.use(
    http.get(store, () =>
      HttpResponse.json({
        page: {
          ...page,
          number: 2,
          fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
        },
        last_synced_at: new Date().toISOString(),
      }),
    ),
  )

  const response = await handle(
    new Request(`${base}/pages/302`, {
      headers: { Origin: appOrigin },
    }),
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({
    error: 'Mushaf page 302 is unavailable.',
  })
})

it('returns 503 with the page number when the retained page has been withdrawn', async () => {
  const { handle } = buildReadFixture()
  server.use(
    http.get(store, () =>
      HttpResponse.json({
        page: null,
        last_synced_at: new Date().toISOString(),
      }),
    ),
  )

  const response = await handle(
    new Request(endpoint, { headers: { Origin: appOrigin } }),
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({
    error: 'Mushaf page 1 is unavailable.',
  })
})

it('returns 503 when a saved page reaches its sync deadline', async () => {
  const { handle, page } = buildReadFixture()
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  server.use(
    http.get(store, () =>
      HttpResponse.json({
        page,
        last_synced_at: new Date(Date.now() - sevenDaysMs).toISOString(),
      }),
    ),
  )

  const response = await handle(
    new Request(endpoint, { headers: { Origin: appOrigin } }),
  )

  expect(response.status).toBe(503)
})

it('returns 404 for a numbered page outside the edition', async () => {
  const { handle } = buildReadFixture()

  const response = await handle(
    new Request(`${base}/pages/605`, {
      headers: { Origin: appOrigin },
    }),
  )

  expect(response.status).toBe(404)
})

it.each(['POST', 'OPTIONS'])(
  'returns documented 405 with Allow GET for %s from an allowed origin',
  async (method) => {
    const { handle } = buildReadFixture()
    const read = new Request(endpoint, { headers: { Origin: appOrigin } })

    const response = await handle(new Request(read, { method }))

    expect(response.status).toBe(405)
    expect(response.headers.get('Allow')).toBe('GET')
    expect(await readDocumentedJson(read, response)).toEqual({
      error: 'Method not allowed.',
    })
  },
)

it('returns 503 when the data store rejects the read', async () => {
  const { handle } = buildReadFixture()
  server.use(http.get(store, () => new HttpResponse(null, { status: 503 })))

  const response = await handle(
    new Request(endpoint, { headers: { Origin: appOrigin } }),
  )

  expect(response.status).toBe(503)
})
