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

it('rejects conflicting commentary attribution instead of serving it as the requested source', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/tafsirs/169/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        tafsir: {
          resource_id: 169,
          resource_name: 'Other',
          language_id: 38,
          text: 'Hidden',
          verse_key: '2:120',
          verses: { '2:120': {} },
        },
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/study?ayah=2:120&view=169',
  )

  const response = await buildQuranHandler()(request)

  expect(response.status).toBe(502)
  expect(await response.text()).not.toContain('Hidden')
})

it('shows only English verse media metadata without unverified media links', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/resources/verse_media`, () =>
      HttpResponse.json({
        verse_media: [
          {
            id: 64,
            name: 'Video commentary',
            author_name: 'Bayyinah',
            language_name: 'english',
            url: 'private',
          },
          {
            id: 3,
            name: 'Other',
            author_name: 'Example',
            language_name: 'urdu',
          },
        ],
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/study?ayah=2:120&view=media',
  )

  const response = await buildQuranHandler()(request)

  expect((await response.json()).items).toEqual([
    { id: '64', title: 'Video commentary', text: 'Bayyinah', lang: 'en' },
  ])
})

it('includes only published English answers covering the selected aayah', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/answers/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        questions: [
          {
            status: 'Published',
            language: 'en',
            body: 'Why?',
            ranges: ['2:119-2:121'],
            answers: [
              { id: '4', language: 'en', status: 'Published', body: 'Answer' },
              { id: '5', language: 'en', status: 'Draft', body: 'Secret' },
            ],
          },
        ],
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/study?ayah=2:120&view=answers-en',
  )

  const response = await buildQuranHandler()(request)

  expect(await response.json()).toMatchObject({
    items: [
      { id: '4', title: 'Why?', text: 'Answer', from: '2:119', to: '2:121' },
    ],
  })
})

it('returns only the requested Arabic narration with its collection and number', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/hadith_references/by_ayah/2\\:120/hadiths`, () =>
      HttpResponse.json({
        language: 'ar',
        hadiths: [
          {
            name: 'البخاري',
            hadithNumber: '3458',
            hadith: [
              { lang: 'en', urn: 1, body: 'Hidden' },
              { lang: 'ar', urn: 2, body: '<p>النص</p>' },
            ],
          },
        ],
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/study?ayah=2:120&view=hadith-ar',
  )

  const response = await buildQuranHandler()(request)

  expect(await response.json()).toMatchObject({
    items: [{ id: '2', lang: 'ar', title: 'البخاري · 3458', text: 'النص' }],
  })
})

it('returns the related passage boundaries and relation', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/related_verses/by_key/2\\:120`, () =>
      HttpResponse.json({
        related_verses: [
          {
            id: 9778,
            verse_key_from: '2:76',
            verse_key_to: '2:77',
            relation: 'History',
          },
        ],
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/study?ayah=2:120&view=related',
  )

  const response = await buildQuranHandler()(request)

  expect(await response.json()).toMatchObject({
    items: [{ id: '9778', from: '2:76', to: '2:77', text: 'History' }],
  })
})

it('shows the selected English work, verified footnote and missing note separately', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/translations/95/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        translations: [
          {
            resource_id: 95,
            resource_name: 'A. Maududi (Tafhim commentary)',
            language_id: 38,
            verse_key: '2:120',
            text: 'Meaning<sup foot_note="17">1</sup><sup foot_note=17>1</sup><sup foot_note=18>2</sup>',
          },
        ],
      }),
    ),
    http.get(`${base}/foot_notes/17`, () =>
      HttpResponse.json({
        foot_note: {
          id: 17,
          language_name: 'english',
          text: '<b>Explanation</b>',
        },
      }),
    ),
    http.get(
      `${base}/foot_notes/18`,
      () => new HttpResponse(null, { status: 404 }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest('v3/quran-com-content-explorer/study?ayah=2:120&view=95'),
  )

  expect(await response.json()).toMatchObject({
    items: [
      {
        id: '95',
        text: 'Meaning',
        notes: [
          { id: 17, text: 'Explanation' },
          { id: 18, text: null },
        ],
      },
    ],
  })
})

it('returns the plain tafsir and its full range when the resource is indexed by the last aayah', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/tafsirs/169/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        tafsir: {
          verses: { '2:120': {}, '2:121': {} },
          verse_key: '2:121',
          resource_id: 169,
          resource_name: 'Ibn Kathir (Abridged)',
          language_id: 38,
          text: '<p>Study</p><script>private</script>',
        },
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/study?ayah=2:120&view=169',
  )

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(200)
  expect(body).toEqual({
    ayah: '2:120',
    view: '169',
    environment: 'prelive',
    path: 'tafsirs/169/by_ayah/2:120?fields=verse_key,resource_id,resource_name,language_id',
    items: [
      {
        id: '169',
        title: 'Ibn Kathir (Abridged)',
        lang: 'en',
        text: 'Study',
        from: '2:120',
        to: '2:121',
      },
    ],
  })
  assertDocumentedResponse(request, response, body)
})
