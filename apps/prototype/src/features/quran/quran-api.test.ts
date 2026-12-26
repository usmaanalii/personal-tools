import { expect, it, onTestFinished, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test-server'
import { createReaderClient } from './reader-client'
import {
  getChapters,
  getVersePage,
  getVerses,
  getWordOccurrence,
} from './quran-api'
import {
  buildOpeningVerse,
  buildVersePageFixture,
  buildWord,
} from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import { WordOccurrenceResponseSchema } from '@scratch-pages/api-contracts/quran-word-details'

it('returns the chapter catalogue with only the supported fields', async () => {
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

it('rejects malformed chapter JSON with the Quran format error', async () => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters', () =>
      HttpResponse.text('<html>Unavailable</html>'),
    ),
  )

  await expect(getChapters(new AbortController().signal)).rejects.toThrow(
    'Quran content has an unexpected format.',
  )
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
])('rejects the chapter list when $reason', async ({ payload }) => {
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters', () =>
      HttpResponse.json(payload),
    ),
  )
  await expect(getChapters(new AbortController().signal)).rejects.toThrow(
    'Quran content has an unexpected format.',
  )
})

function buildOccurrence() {
  const word = buildWord()

  return WordOccurrenceResponseSchema.parse({
    word,
    translation: {
      status: 'available',
      source: 'Quran Foundation',
      language: 'en',
      meaning: word.meaning,
    },
  })
}

function mockOccurrence(details: ReturnType<typeof buildOccurrence>) {
  const requested = vi.fn()
  server.use(
    http.get(
      '*/functions/v1/quran-reader/v3/chapters/1/verses/1/words/1',
      ({ request }) => {
        requested(Object.fromEntries(new URL(request.url).searchParams))

        return HttpResponse.json(details)
      },
    ),
  )

  return requested
}

it('returns the selected word and translation by default', async () => {
  const details = buildOccurrence()
  const requested = mockOccurrence(details)

  const result = await getWordOccurrence(
    details.word,
    new AbortController().signal,
  )

  expect(requested).toHaveBeenCalledExactlyOnceWith({})
  expect(result).toEqual(details)
})

it('returns grammar alongside a temporary Lane error', async () => {
  const details = WordOccurrenceResponseSchema.parse({
    ...buildOccurrence(),
    grammar: {
      source: 'Quranic Arabic Corpus 0.4',
      result: buildGrammarFixture(),
    },
    lane: {
      source: 'Lane’s Arabic-English Lexicon',
      status: 'temporarily_unavailable',
      lookups: [{ root: 'سمو' }],
      lookup: 0,
    },
  })

  const requested = mockOccurrence(details)

  const result = await getWordOccurrence(
    details.word,
    new AbortController().signal,
    {
      include: ['grammar', 'lane'],
    },
  )

  expect(requested).toHaveBeenCalledExactlyOnceWith({ include: 'grammar,lane' })
  expect(result).toEqual(details)
})

it('returns a temporary Lane error when continuing the selected lookup', async () => {
  const laneCursor = `${'a'.repeat(64)}.12.${'b'.repeat(64)}.${'c'.repeat(64)}`
  const details = WordOccurrenceResponseSchema.parse({
    ...buildOccurrence(),
    lane: {
      source: 'Lane’s Arabic-English Lexicon',
      status: 'temporarily_unavailable',
      lookups: [{ root: 'سمو' }, { lemma: 'اسم' }],
      lookup: 1,
    },
  })

  const requested = mockOccurrence(details)

  const result = await getWordOccurrence(
    details.word,
    new AbortController().signal,
    {
      include: ['lane'],
      laneLookup: 1,
      laneCursor,
    },
  )

  expect(requested).toHaveBeenCalledExactlyOnceWith({
    include: 'lane',
    laneLookup: '1',
    laneCursor,
  })
  expect(result.lane).toEqual(details.lane)
})

it('rejects an occurrence response that omits the requested dictionary', async () => {
  const details = buildOccurrence()
  mockOccurrence(details)

  const result = getWordOccurrence(details.word, new AbortController().signal, {
    include: ['mufradat'],
  })

  await expect(result).rejects.toThrow(
    'Quran content has an unexpected format.',
  )
})

it('returns the requested public verse page for a guest', async () => {
  const config = {
    supabaseUrl: 'https://reader.example',
    supabasePublishableKey: 'reader-key',
  }

  const reader = createReaderClient(config)
  const { number, arabic, translation } = buildOpeningVerse()
  const page = buildVersePageFixture(1, {
    verses: [{ number, arabic, translationHtml: translation }],
    translationName: 'Translator',
    nextPage: 2,
  })

  server.use(
    http.get(
      `${config.supabaseUrl}/functions/v1/quran-reader/v3/chapters/1/verses`,
      ({ request }) => {
        if (
          request.headers.has('authorization') ||
          request.headers.get('apikey') !== config.supabasePublishableKey ||
          new URL(request.url).search !== '?page=1'
        )
          return new HttpResponse(null, { status: 400 })

        return HttpResponse.json(page)
      },
    ),
  )

  const result = await reader.verses(1, 1)

  expect(result).toEqual(page)
})

function mockOpeningPage() {
  const { number, arabic, translation, words } = buildOpeningVerse()
  const translationName = 'Translator'
  const requested = vi.fn()
  server.use(
    http.get(
      '*/functions/v1/quran-reader/v3/chapters/1/verses',
      ({ request }) => {
        const params = new URL(request.url).searchParams
        requested(params.getAll('include'))

        return HttpResponse.json(
          buildVersePageFixture(1, {
            verses: [
              {
                number,
                arabic,
                translationHtml: translation,
                ...(params.has('include') && { words }),
              },
            ],
            translationName,
            nextPage: null,
          }),
        )
      },
    ),
  )

  return { requested, number, arabic, translation, translationName }
}

it('returns attributed verse text by default', async () => {
  const { requested, number, arabic, translation, translationName } =
    mockOpeningPage()

  const page = await getVersePage({ chapter: 1 }, new AbortController().signal)

  expect(requested).toHaveBeenCalledExactlyOnceWith([])
  expect(page).toEqual({
    chapter: 1,
    items: [{ number, arabic, translation }],
    translationName,
    nextPage: null,
  })
})

it('returns word positions and meanings when only words are requested', async () => {
  const { requested } = mockOpeningPage()

  const page = await getVersePage(
    { chapter: 1, include: ['words'] },
    new AbortController().signal,
  )

  expect(requested).toHaveBeenCalledExactlyOnceWith(['words'])
  expect(page.items[0]?.words?.[0]).toMatchObject({
    position: 1,
    meaning: 'In (the) name',
  })
})

it('rejects repeated verse selectors before requesting the page', async () => {
  const { requested } = mockOpeningPage()

  const page = getVersePage(
    { chapter: 1, include: ['words', 'words'] },
    new AbortController().signal,
  )

  await expect(page).rejects.toThrow('Duplicate include selectors')
  expect(requested).not.toHaveBeenCalled()
})

it('returns verse text with the translator’s name', async () => {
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
])('rejects the verse page when $reason', async ({ payload }) => {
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

it('rejects with the cancellation reason when aborted while reading a problem response', async () => {
  const controller = new AbortController()
  const reason = new DOMException('Left the reader', 'AbortError')
  const body = new ReadableStream<Uint8Array>(
    {
      pull(stream) {
        controller.abort(reason)
        stream.error(reason)
      },
    },
    { highWaterMark: 0 },
  )

  const request = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    new Response(body, {
      status: 400,
      headers: { 'Content-Type': 'application/problem+json' },
    }),
  )

  onTestFinished(() => {
    request.mockRestore()
  })

  const chapters = getChapters(controller.signal)

  await expect(chapters).rejects.toBe(reason)
})

it('rejects a chapter request with an already aborted signal', async () => {
  const controller = new AbortController()
  controller.abort()
  await expect(getChapters(controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
})

it('returns word meanings when only the grammar is malformed', async () => {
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
