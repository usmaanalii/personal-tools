import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test-server'
import { getChapters, getVerses } from './quran-api'

it('returns the v3 chapter catalogue and ignores extra response fields', async () => {
  const chapters = [
    {
      id: 1,
      name: 'Al-Fatihah',
      arabic: 'الفاتحة',
      meaning: 'The Opening',
      verses: 7,
      place: 'Meccan',
    },
  ]

  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters', () =>
      HttpResponse.json({ items: chapters, futureField: true }),
    ),
  )

  const result = await getChapters(new AbortController().signal)

  expect(result).toEqual(chapters)
})

it.each([
  { reason: 'the chapter list is empty', payload: { items: [] } },
  { reason: 'chapter details are missing', payload: { items: [{ id: 1 }] } },
  {
    reason: 'a chapter has an unknown revelation place',
    payload: {
      items: [
        {
          id: 1,
          name: 'Name',
          arabic: 'نص',
          meaning: 'Meaning',
          verses: 7,
          place: 'Unknown',
        },
      ],
    },
  },
])('rejects the response when $reason', async ({ payload }) => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters', () =>
      HttpResponse.json(payload),
    ),
  )
  await expect(getChapters(new AbortController().signal)).rejects.toThrow(
    'Quran content has an unexpected format.',
  )
})

it('returns v3 verse text and translator attribution', async () => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters/1/verses', () =>
      HttpResponse.json({
        chapter: 1,
        items: [{ number: 1, arabic: 'نص', translation: 'Translation' }],
        translationName: 'An independently selected translation',
        nextPage: null,
        futureField: true,
      }),
    ),
  )

  expect(await getVerses(1, 1, new AbortController().signal)).toEqual({
    verses: [{ number: 1, arabic: 'نص', translation: 'Translation' }],
    translationName: 'An independently selected translation',
    nextPage: null,
  })
})

it.each([
  {
    reason: 'the verse list is empty',
    payload: {
      chapter: 1,
      items: [],
      translationName: 'Translator',
      nextPage: null,
    },
  },
  {
    reason: 'translator attribution is missing',
    payload: {
      chapter: 1,
      items: [{ number: 1, arabic: 'نص', translation: 'Text' }],
      nextPage: null,
    },
  },
  {
    reason: 'the next page exceeds the supported page limit',
    payload: {
      chapter: 1,
      items: [{ number: 1, arabic: 'نص', translation: 'Text' }],
      translationName: 'Translator',
      nextPage: 16,
    },
  },
])('rejects the response when $reason', async ({ payload }) => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters/1/verses', () =>
      HttpResponse.json(payload),
    ),
  )
  await expect(getVerses(1, 1, new AbortController().signal)).rejects.toThrow(
    'Quran content has an unexpected format.',
  )
})

it('rejects nonsequential verse pagination', async () => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters/1/verses', () =>
      HttpResponse.json({
        chapter: 1,
        items: [{ number: 1, arabic: 'نص', translation: 'Text' }],
        translationName: 'Translator',
        nextPage: 3,
      }),
    ),
  )
  await expect(getVerses(1, 1, new AbortController().signal)).rejects.toThrow(
    'Quran pagination has an unexpected format.',
  )
})

it('rejects a chapter request with an already aborted signal', async () => {
  const controller = new AbortController()
  controller.abort()
  await expect(getChapters(controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
})

it('preserves valid word meanings when only their grammar response is malformed', async () => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters/1/verses', () =>
      HttpResponse.json({
        chapter: 1,
        items: [
          {
            number: 1,
            arabic: 'بِسْمِ',
            translation: 'In the name',
            words: [
              {
                position: 1,
                arabic: 'بِسْمِ',
                meaning: 'In (the) name',
                transliteration: null,
                grammar: { status: 'available', segments: [] },
              },
            ],
          },
        ],
        translationName: 'Translator',
        nextPage: null,
      }),
    ),
  )
  const page = await getVerses(1, 1, new AbortController().signal)
  expect(page.verses[0]?.words).toEqual([
    {
      chapter: 1,
      verse: 1,
      position: 1,
      arabic: 'بِسْمِ',
      meaning: 'In (the) name',
      transliteration: null,
      grammar: { status: 'temporarily_unavailable' },
    },
  ])
})

it.each([
  { reason: 'word data is null', words: null },
  { reason: 'the word list is empty', words: [] },
  { reason: 'word details are missing', words: [{ position: 1 }] },
  {
    reason: 'word positions do not start at one',
    words: [
      {
        position: 2,
        arabic: 'نص',
        meaning: null,
        transliteration: null,
      },
    ],
  },
])('returns verse text without words when $reason', async ({ words }) => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters/1/verses', () =>
      HttpResponse.json({
        chapter: 1,
        items: [{ number: 1, arabic: 'نص', translation: 'Text', words }],
        translationName: 'Translator',
        nextPage: null,
      }),
    ),
  )
  expect(await getVerses(1, 1, new AbortController().signal)).toEqual({
    verses: [{ number: 1, arabic: 'نص', translation: 'Text' }],
    translationName: 'Translator',
    nextPage: null,
  })
})
