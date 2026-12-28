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

it('rejects a media URL from an unapproved host even with the expected aayah filename', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/recitations/7/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        audio_files: [
          { verse_key: '2:120', url: 'https://example.org/002120.mp3' },
        ],
      }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest(
      'v3/quran-com-content-explorer/audio?ayah=2:120&mode=ayah&id=7',
    ),
  )

  expect(response.status).toBe(502)
  expect(await response.text()).not.toContain('example.org')
})

it('returns 400 for a chapter-only reciter requested for aayah playback', async () => {
  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/audio?ayah=2:120&mode=ayah&id=173',
  )

  const response = await buildQuranHandler()(request)

  expect(response.status).toBe(400)
})

it('keeps multi-word timing ranges without guessing an individual word duration', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/recitations/8/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        audio_files: [
          {
            verse_key: '2:120',
            url: 'Minshawi/Mujawwad/mp3/002120.mp3',
            segments: [[8, 10, 21620, 33220]],
          },
        ],
      }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest(
      'v3/quran-com-content-explorer/audio?ayah=2:120&mode=ayah&id=8',
    ),
  )

  expect(await response.json()).toMatchObject({
    segments: [{ position: 9, through: 10, start: 21620, end: 33220 }],
  })
})

it('rejects an aayah recording whose filename identifies a different verse', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/recitations/7/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        audio_files: [{ verse_key: '2:120', url: 'Alafasy/mp3/002121.mp3' }],
      }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest(
      'v3/quran-com-content-explorer/audio?ayah=2:120&mode=ayah&id=7',
    ),
  )

  expect(response.status).toBe(502)
})

it('returns only the verified word at the requested one-based position', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/verses/by_key/2\\:120`, () =>
      HttpResponse.json({
        verse: {
          verse_key: '2:120',
          words: [
            {
              char_type_name: 'word',
              position: 1,
              text_uthmani: 'وَلَن',
              audio_url: 'wbw/002_120_001.mp3',
            },
            {
              char_type_name: 'word',
              position: 2,
              text_uthmani: 'تَرْضَىٰ',
              audio_url: 'wbw/002_120_002.mp3',
            },
          ],
        },
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/audio?ayah=2:120&mode=word&id=2',
  )
  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(body).toEqual({
    environment: 'prelive',
    ayah: '2:120',
    mode: 'word',
    id: '2',
    path: 'verses/by_key/2:120?words=true&word_fields=audio_url,text_uthmani',
    url: 'https://audio.qurancdn.com/wbw/002_120_002.mp3',
    text: 'تَرْضَىٰ',
    segments: [],
  })
  assertDocumentedResponse(request, response, body)
})

it('returns chapter audio with only the requested aayah timestamps and word offsets', async () => {
  mockUpstreamChapters()
  const url =
    'https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/2.mp3'
  server.use(
    http.get(`${base}/chapter_recitations/7/2`, () =>
      HttpResponse.json({
        audio_file: {
          chapter_id: 2,
          audio_url: url,
          timestamps: [
            { verse_key: '2:119', timestamp_from: 10, timestamp_to: 20 },
            {
              verse_key: '2:120',
              timestamp_from: 20,
              timestamp_to: 40,
              segments: [
                [1, 20, 25],
                [2, 25, 40],
              ],
            },
          ],
        },
      }),
    ),
  )

  const response = await buildQuranHandler()(
    buildQuranRequest(
      'v3/quran-com-content-explorer/audio?ayah=2:120&mode=chapter&id=7',
    ),
  )

  expect(await response.json()).toEqual({
    environment: 'prelive',
    ayah: '2:120',
    mode: 'chapter',
    id: '7',
    path: 'chapter_recitations/7/2?segments=true',
    url,
    start: 20,
    end: 40,
    segments: [
      { position: 1, start: 20, end: 25 },
      { position: 2, start: 25, end: 40 },
    ],
  })
})

it('returns the selected aayah recording and normalizes numeric timing strings without leaking extras', async () => {
  mockUpstreamChapters()
  server.use(
    http.get(`${base}/recitations/3/by_ayah/2\\:120`, () =>
      HttpResponse.json({
        audio_files: [
          {
            verse_key: '2:120',
            url: 'Sudais/mp3/002120.mp3',
            segments: [['0', '1', '70', '910']],
            extra: 'secret',
          },
        ],
      }),
    ),
  )

  const request = buildQuranRequest(
    'v3/quran-com-content-explorer/audio?ayah=2:120&mode=ayah&id=3',
  )

  const response = await buildQuranHandler()(request)
  const body: unknown = await response.json()

  expect(response.status).toBe(200)
  expect(body).toEqual({
    environment: 'prelive',
    ayah: '2:120',
    mode: 'ayah',
    id: '3',
    path: 'recitations/3/by_ayah/2:120?fields=segments,verse_key,url',
    url: 'https://audio.qurancdn.com/Sudais/mp3/002120.mp3',
    segments: [{ position: 1, start: 70, end: 910 }],
  })
  assertDocumentedResponse(request, response, body)
})
