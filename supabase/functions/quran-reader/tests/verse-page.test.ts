import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createReaderHandler } from '../reader-http'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
  origin,
} from './test-utils/content-requests'
import {
  buildProviderVerseResponse,
  mockProviderRequests,
} from './test-utils/verse-word-requests'

it('returns attributed plain text from the provider translation markup', async () => {
  const markup =
    '<em>In</em> the&nbsp;name<sup>1</sup><style>.note{}</style><script>footnote()</script>'
  const source = buildProviderVerseResponse()
  mockProviderRequests(
    {
      ...source,
      verses: source.verses.map((verse) => ({
        ...verse,
        translations: [{ resource_id: 85, text: markup }],
      })),
    },
    { expectWordFields: false },
  )

  const handler = buildQuranHandler()
  const v3 = await handler(buildQuranRequest('v3/chapters/1/verses'))

  expect(v3.status).toBe(200)
  expect(await v3.json()).toEqual({
    chapter: 1,
    items: [{ number: 1, arabic: 'بِسْمِ', translation: 'In the\u00a0name' }],
    translationName: 'M.A.S. Abdel Haleem',
    nextPage: null,
  })
})

it('returns canonical words and temporary grammar status when enrichment fails', async () => {
  mockProviderRequests(buildProviderVerseResponse())
  const handler = buildQuranHandler({
    readMorphology: async () => {
      throw new Error('Missing corpus chapter')
    },
  })

  const response = await handler(
    buildQuranRequest(
      'v3/chapters/1/verses?include=words,grammar,lane,mufradat',
    ),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    chapter: 1,
    items: [
      {
        number: 1,
        translation: 'In the name',
        words: [
          {
            position: 1,
            arabic: 'بِسْمِ',
            meaning: 'In (the) name',
            transliteration: "bis'mi",
            grammar: { status: 'temporarily_unavailable' },
            availability: {
              corpus: 'temporarily_unavailable',
              lane: 'unknown',
              mufradat: 'unknown',
            },
          },
        ],
      },
    ],
  })
})

it.each([
  { problem: 'a verse from the previous page', number: 20, nextPage: null },
  { problem: 'a repeated page number', number: 21, nextPage: 2 },
])(
  'returns 502 when a standalone source supplies $problem',
  async ({ number, nextPage }) => {
    const handler = createReaderHandler({
      origins: [origin],
      readVersePage: async () => ({
        verses: [{ number, arabic: 'نص', translationHtml: 'Text' }],
        translationName: 'Example',
        nextPage,
      }),
    })

    const response = await handler(
      buildQuranRequest('v3/chapters/2/verses?page=2'),
    )

    expect(response.status).toBe(502)
    expect(await response.json()).toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
    })
  },
)

it.each([
  { mismatch: 'chapter', chapter: 1, verse: 1 },
  { mismatch: 'verse', chapter: 2, verse: 2 },
])(
  'keeps the verse text and omits words from another $mismatch',
  async ({ chapter, verse }) => {
    const handler = createReaderHandler({
      origins: [origin],
      readVersePage: async () => ({
        verses: [
          {
            number: 1,
            arabic: 'الم',
            translationHtml: 'Alif Lam Mim',
            words: [
              {
                chapter,
                verse,
                position: 1,
                arabic: 'بِسْمِ',
                transliteration: null,
                meaning: 'In the name',
              },
            ],
          },
        ],
        translationName: 'Example',
        nextPage: null,
      }),
    })

    const response = await handler(
      buildQuranRequest('v3/chapters/2/verses?include=words'),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      chapter: 2,
      items: [{ number: 1, arabic: 'الم', translation: 'Alif Lam Mim' }],
      translationName: 'Example',
      nextPage: null,
    })
  },
)

it('returns 502 when plain text contains a verse outside the requested page', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/2',
      () => HttpResponse.json(buildProviderVerseResponse([], { verse: 21 })),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/chapters/2/verses?page=1'),
  )

  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' })
})

it('rejects a provider page with verses out of canonical order', async () => {
  const second = buildProviderVerseResponse([], { verse: 2 })
  const first = buildProviderVerseResponse([], { verse: 1 })
  mockProviderRequests(
    { ...second, verses: [...second.verses, ...first.verses] },
    { expectWordFields: false },
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/chapters/1/verses'),
  )

  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' })
})
