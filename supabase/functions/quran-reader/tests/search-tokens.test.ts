import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { buildProviderChapter } from './test-utils/search-chapters'
import {
  buildQuranHandler,
  buildQuranRequest,
} from './test-utils/content-requests'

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
  expect((await handler(buildQuranRequest())).status).toBe(200)
  const response = await handler(
    buildQuranRequest('v3/search?query=mercy&language=english'),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    status: 'ready',
    items: [],
    nextCursor: null,
    coverage: 'limited',
  })
  expect((await handler(buildQuranRequest())).status).toBe(200)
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
    buildQuranRequest('v3/search?query=mercy&language=english'),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    status: 'ready',
    items: [{ chapter: 1, verse: 3, translation: 'Merciful' }],
  })
  expect(contentTokens).toBe(2)
})

it('lets an independent search finish with the shared token after the first caller aborts', async () => {
  const tokenStarted = Promise.withResolvers<void>()
  const releaseToken = Promise.withResolvers<void>()
  const scopes: string[] = []
  server.use(
    http.post(
      'https://prelive-oauth2.quran.foundation/oauth2/token',
      async ({ request }) => {
        const scope =
          new URLSearchParams(await request.text()).get('scope') ?? ''
        scopes.push(scope)
        if (scope === 'search') {
          tokenStarted.resolve()
          await releaseToken.promise
        }

        return HttpResponse.json({
          access_token: `${scope}-token`,
          expires_in: 3600,
        })
      },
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
  const handler = buildQuranHandler()
  const controller = new AbortController()
  const request = () =>
    buildQuranRequest('v3/search?query=mercy&language=english')

  const first = handler(new Request(request(), { signal: controller.signal }))
  await tokenStarted.promise
  const second = handler(request())
  controller.abort()
  releaseToken.resolve()
  const [aborted, ready] = await Promise.all([first, second])

  expect(aborted.status).toBe(502)
  expect(ready.status).toBe(200)
  expect(await ready.json()).toMatchObject({ status: 'ready', items: [] })
  expect(scopes).toEqual(['search', 'content'])
})
