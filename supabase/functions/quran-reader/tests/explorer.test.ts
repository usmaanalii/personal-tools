import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { assertDocumentedResponse } from '../../tests/openapi.ts'
import { server } from '../../tests/server'
import {
  buildQuranHandler,
  buildQuranRequest,
  mockUpstreamChapters,
} from './test-utils/content-requests'

const base = 'https://apis-prelive.quran.foundation/content/api/v4'

function mockTranslation(key: string, resource = 20) {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/translations/20/by_ayah/2\\:120`, ({ request }) => {
      expect(new URL(request.url).search).toBe(
        '?fields=verse_key,resource_id,resource_name',
      )

      return HttpResponse.json({
        translations: [
          {
            id: 38,
            resource_name: 'Saheeh International',
            resource_id: resource,
            verse_key: key,
            text: 'First <b>line</b><sup>2</sup><script>secret</script>',
            private: 'secret',
          },
        ],
      })
    }),
  )
}

it('returns only the selected translation, attribution and plain text without provider extras', async () => {
  mockTranslation('2:120')
  const request = buildQuranRequest('v3/explorer/translation?ayah=2:120')

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(200)
  expect(body).toEqual({
    environment: 'prelive',
    translations: [
      {
        id: 38,
        resource_id: 20,
        resource_name: 'Saheeh International',
        verse_key: '2:120',
        text: 'First line',
      },
    ],
  })
  assertDocumentedResponse(request, response, body)
})

it('reuses source metadata for repeated opens without another provider request', async () => {
  mockUpstreamChapters()
  const requests: string[] = []
  server.use(
    http.get(`${base}/*`, ({ request }) => {
      const key = new URL(request.url).pathname.split('/').at(-1) ?? ''
      requests.push(key)

      if (key === 'qaris') return HttpResponse.json([])
      if (key === 'chapter_reciters') return HttpResponse.json({ reciters: [] })
      if (key === 'mushafs')
        return HttpResponse.json({
          mushafs: [{ id: 1, name: 'Madani', font: 'QPC' }],
        })

      return HttpResponse.json({ [key]: [] })
    }),
  )
  const handle = buildQuranHandler()

  const first = await handle(buildQuranRequest('v3/explorer/sources'))
  const second = await handle(buildQuranRequest('v3/explorer/sources'))

  expect(first.status).toBe(200)
  expect(await second.json()).toEqual(await first.json())
  expect(requests).toHaveLength(9)
})

it('lists Arabic and English works and recitations while excluding unrelated works and mixed audio', async () => {
  mockUpstreamChapters()
  const collections = [
    [
      'resources/translations',
      {
        translations: [
          {
            id: 20,
            name: 'Saheeh International',
            language_name: 'english',
            secret: 'hidden',
          },
          { id: 30, name: 'Other', language_name: 'french' },
        ],
      },
    ],
    [
      'resources/tafsirs',
      {
        tafsirs: [
          {
            id: 4,
            name: 'Explanation',
            translated_name: { name: 'تفسير' },
            language_name: 'arabic',
          },
        ],
      },
    ],
    ['resources/word_by_word_translations', { word_by_word_translations: [] }],
    ['resources/chapter_infos', { chapter_infos: [] }],
    ['resources/verse_media', { verse_media: [] }],
    ['mushafs', { mushafs: [{ id: 1, name: 'Madani', font: 'QPC' }] }],
    [
      'resources/recitations',
      { recitations: [{ id: 3, reciter_name: 'Reader', style: null }] },
    ],
    [
      'resources/chapter_reciters',
      { reciters: [{ id: 5, name: 'Reader', style: { name: 'Murattal' } }] },
    ],
    [
      'audio/qaris',
      [
        { id: 11, name: 'Reciter', arabic_name: 'قارئ', section_id: 1 },
        { id: 12, name: 'Mixed', section_id: 4 },
      ],
    ],
  ] as const

  server.use(
    ...collections.map(([path, data]) =>
      http.get(`${base}/${path}`, () => HttpResponse.json(data)),
    ),
  )
  const request = buildQuranRequest('v3/explorer/sources')

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(200)
  expect(body).toEqual([
    {
      id: 20,
      name: 'Saheeh International',
      language: 'English',
      group: 'Translations and transliteration',
    },
    { id: 4, name: 'تفسير', language: 'Arabic', group: 'Tafsir' },
    {
      id: 1,
      name: 'Madani',
      language: 'Arabic',
      group: 'Mushafs',
      detail: 'QPC',
    },
    { id: 3, name: 'Reader', language: 'Arabic', group: 'Aayah recitations' },
    {
      id: 5,
      name: 'Reader',
      language: 'Arabic',
      group: 'Chapter reciters',
      detail: 'Murattal',
    },
    {
      id: 11,
      name: 'Reciter',
      language: 'Arabic',
      group: 'Qaris',
      detail: 'قارئ',
    },
  ])
  assertDocumentedResponse(request, response, body)
})

it('reports an absent upstream aayah as not found without exposing provider details', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/translations/20/by_ayah/1\\:8`, () =>
      HttpResponse.text('secret', { status: 404 }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/explorer/translation?ayah=1:8'),
  )

  expect(response.status).toBe(404)
  expect(await response.text()).not.toContain('secret')
})

it('pauses subsequent Explorer reads when the provider asks for a retry delay', async () => {
  mockUpstreamChapters()
  const handler = buildQuranHandler()
  server.use(
    http.get(
      `${base}/translations/20/by_ayah/2\\:120`,
      () =>
        new HttpResponse(null, {
          status: 429,
          headers: { 'Retry-After': '45' },
        }),
      { once: true },
    ),
  )

  const first = await handler(
    buildQuranRequest('v3/explorer/translation?ayah=2:120'),
  )
  const next = await handler(
    buildQuranRequest('v3/explorer/translation?ayah=2:121'),
  )

  expect(first.status).toBe(429)
  expect(next.status).toBe(429)
  expect(Number(next.headers.get('Retry-After'))).toBeGreaterThan(0)
})

it.each([
  ['2:121', 20],
  ['2:120', 85],
])(
  'withholds a provider mismatch for %s and resource %i with a safe problem code',
  async (ayah, resource) => {
    mockTranslation(ayah, resource)
    const request = buildQuranRequest('v3/explorer/translation?ayah=2:120')

    const response = await buildQuranHandler()(request)
    const problem: unknown = await response.json()

    expect(response.status).toBe(502)
    expect(problem).toMatchObject({ code: 'INVALID_TRANSLATION' })
    expect(JSON.stringify(problem)).not.toContain('First')
    assertDocumentedResponse(request, response, problem)
  },
)
