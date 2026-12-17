import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { pageOneSchema } from '../../../../packages/api-contracts/src/quran-com-mushaf.ts'
import { createMushafReadHandler } from '../read.ts'
import { server } from '../../tests/server'

const databaseUrl = 'https://db.example'
const appOrigin = 'https://prototype.example'
const endpoint = 'https://edge.example/functions/v1/quran-com-mushaf/page-1'

function buildReadFixture() {
  const page = pageOneSchema.parse({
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
  })

  return { handle, page }
}

it.each([endpoint, 'https://edge.example/functions/v1/quran-mushaf/page-1'])(
  'returns only the retained page to the Prototype origin with caching disabled at %s',
  async (url) => {
    const { handle, page } = buildReadFixture()
    server.use(
      http.get(`${databaseUrl}/rest/v1/quran_mushaf_page_one`, () =>
        HttpResponse.json({
          page,
          last_synced_at: new Date().toISOString(),
          checkpoint: 'private-checkpoint',
        }),
      ),
    )

    const response = await handle(
      new Request(url, { headers: { Origin: appOrigin } }),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(appOrigin)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual(page)
  },
)

it.each([
  'https://edge.example/functions/v1/quran-com-mushaf',
  'https://edge.example/quran-com-mushaf',
  'https://edge.example/functions/v1/quran-mushaf',
])(
  'returns the requested page of the retained edition without the sync checkpoint at %s',
  async (baseUrl) => {
    const { handle, page } = buildReadFixture()
    const number = 604
    const requested = {
      ...page,
      number,
      fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
    }

    server.use(
      http.get(
        `${databaseUrl}/rest/v1/rpc/quran_mushaf_read_page`,
        ({ request }) => {
          const requestedNumber = new URL(request.url).searchParams.get(
            'page_number',
          )

          return HttpResponse.json({
            page: { ...requested, number: Number(requestedNumber) },
            last_synced_at: new Date().toISOString(),
            checkpoint: 'private-checkpoint',
          })
        },
      ),
    )

    const response = await handle(
      new Request(`${baseUrl}/pages/${number}`, {
        headers: { Origin: appOrigin },
      }),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual(requested)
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

it('returns unavailable when storage supplies a different numbered page', async () => {
  const { handle, page } = buildReadFixture()

  server.use(
    http.get(`${databaseUrl}/rest/v1/rpc/quran_mushaf_read_page`, () =>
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
    new Request(endpoint.replace('page-1', 'pages/302'), {
      headers: { Origin: appOrigin },
    }),
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({
    error: 'Mushaf page 302 is unavailable.',
  })
})

it('returns an unavailable response when the retained page has been withdrawn', async () => {
  const { handle } = buildReadFixture()
  server.use(
    http.get(`${databaseUrl}/rest/v1/quran_mushaf_page_one`, () =>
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

it('returns an unavailable response when a saved page reaches its sync deadline', async () => {
  const { handle, page } = buildReadFixture()
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  server.use(
    http.get(`${databaseUrl}/rest/v1/quran_mushaf_page_one`, () =>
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

it('returns 404 for the /page-2 route', async () => {
  const { handle, page } = buildReadFixture()
  server.use(
    http.get(`${databaseUrl}/rest/v1/quran_mushaf_page_one`, () =>
      HttpResponse.json({ page, last_synced_at: new Date().toISOString() }),
    ),
  )

  const response = await handle(
    new Request(endpoint.replace('page-1', 'page-2'), {
      headers: { Origin: appOrigin },
    }),
  )

  expect(response.status).toBe(404)
})

it('rejects POST even when a page is available', async () => {
  const { handle, page } = buildReadFixture()
  server.use(
    http.get(`${databaseUrl}/rest/v1/quran_mushaf_page_one`, () =>
      HttpResponse.json({ page, last_synced_at: new Date().toISOString() }),
    ),
  )

  const response = await handle(
    new Request(endpoint, { method: 'POST', headers: { Origin: appOrigin } }),
  )

  expect(response.status).toBe(405)
  expect(response.headers.get('Allow')).toBe('GET')
})

it('returns an unavailable response when the data store rejects the read', async () => {
  const { handle, page } = buildReadFixture()
  server.use(
    http.get(`${databaseUrl}/rest/v1/quran_mushaf_page_one`, () =>
      HttpResponse.json(
        { page, last_synced_at: new Date().toISOString() },
        { status: 503 },
      ),
    ),
  )

  const response = await handle(
    new Request(endpoint, { headers: { Origin: appOrigin } }),
  )

  expect(response.status).toBe(503)
})
