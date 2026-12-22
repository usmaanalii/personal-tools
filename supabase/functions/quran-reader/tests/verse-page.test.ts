import { expect, it } from 'vitest'
import {
  buildQuranHandler,
  buildQuranRequest,
} from './test-utils/content-requests'
import {
  buildProviderVerseResponse,
  mockProviderRequests,
} from './test-utils/verse-word-requests'

it('returns attributed plain text in v3 and preserves provider markup in v2', async () => {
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
  const v2 = await handler(buildQuranRequest('v2/verses?chapter=1'))

  expect(v3.status).toBe(200)
  expect(await v3.json()).toEqual({
    chapter: 1,
    items: [{ number: 1, arabic: 'بِسْمِ', translation: 'In the\u00a0name' }],
    translationName: 'M.A.S. Abdel Haleem',
    nextPage: null,
  })
  expect(v2.status).toBe(200)
  expect(await v2.json()).toMatchObject({
    verses: [{ translationHtml: markup }],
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
