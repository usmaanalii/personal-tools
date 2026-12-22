import { expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import { importCorpus } from '../../../../apps/prototype/scripts/quran-data/corpus.ts'
import { VersePageSchema } from '../../../../packages/api-contracts/src/quran.ts'
import {
  buildProviderVerseResponse,
  buildProviderWord,
  mockProviderAndRequestVerses,
  mockProviderRequests,
  origin,
} from './test-utils/verse-word-requests'
import { buildBismiChapter } from './test-utils/morphology-fixtures'

it('attaches source grammar to a validated occurrence while retaining its meaning', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    { readMorphology: async () => buildBismiChapter() },
  )
  expect(response.status).toBe(200)
  const body = VersePageSchema.parse(await response.json())
  expect(body.items[0]?.words?.[0]).toEqual({
    position: 1,
    arabic: 'بِسْمِ',
    transliteration: "bis'mi",
    meaning: 'In (the) name',
    availability: { corpus: 'lexical', lane: 'unknown', mufradat: 'unknown' },
    grammar: {
      status: 'available',
      segments: [
        {
          kind: 'prefix',
          arabic: 'بِ',
          partOfSpeech: 'Preposition',
          root: null,
          lemma: null,
          features: ['Preposition prefix'],
        },
        {
          kind: 'stem',
          arabic: 'سْمِ',
          partOfSpeech: 'Noun',
          root: 'سمو',
          lemma: 'ٱسْم',
          features: ['Masculine', 'Genitive'],
        },
      ],
    },
  })
})

it('marks a missing occurrence unavailable without borrowing a repeated word’s analysis', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([
      buildProviderWord({ position: 1 }),
      buildProviderWord({ position: 2 }),
    ]),
    { readMorphology: async () => buildBismiChapter() },
  )
  const body = VersePageSchema.parse(await response.json())
  expect(body.items[0]?.words).toMatchObject([
    { grammar: { status: 'available' }, availability: { corpus: 'lexical' } },
    {
      grammar: { status: 'unavailable' },
      availability: { corpus: 'missing', lane: 'unknown', mufradat: 'unknown' },
    },
  ])
})

it('reports corpus grammar and missing dictionary coverage for a grammar-only occurrence', async () => {
  const chapter = importCorpus('(1:1:1:1)\tbi\tP\tPREFIX|bi+').chapters['1']
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([{ ...buildProviderWord(), text_uthmani: 'بِ' }]),
    { readMorphology: async () => chapter },
  )
  expect(
    VersePageSchema.parse(await response.json()).items[0]?.words,
  ).toMatchObject([
    {
      grammar: { status: 'available' },
      availability: {
        corpus: 'grammar_only',
        lane: 'missing',
        mufradat: 'missing',
      },
    },
  ])
})

it('preserves verses and meanings when grammar data cannot be read', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    {
      readMorphology: async () => {
        throw new Error('Missing packaged chapter')
      },
    },
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    items: [
      {
        arabic: 'بِسْمِ',
        translation: 'In the name',
        words: [
          {
            meaning: 'In (the) name',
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

it('returns 502 without waiting for a morphology read that starts as the reader cancels', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const controller = new AbortController()
    const started = Promise.withResolvers<void>()
    mockProviderRequests(buildProviderVerseResponse())
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment: 'prelive',
      origins: [origin],
      readMorphology: () => {
        controller.abort()
        started.resolve()
        return new Promise<unknown>(() => {})
      },
    })

    const pending = handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v3/chapters/1/verses?include=words,grammar,lane,mufradat',
        {
          headers: { Origin: origin },
          signal: controller.signal,
        },
      ),
    )
    await started.promise
    await vi.advanceTimersByTimeAsync(0)

    expect((await Promise.race([pending, Promise.resolve(null)]))?.status).toBe(
      502,
    )
  } finally {
    vi.useRealTimers()
  }
})

it('returns the required verses with grammar temporarily unavailable when the total deadline expires', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const totalBudgetMs = 120
    const providerElapsedMs = 80
    const providerStarted = Promise.withResolvers<void>()
    const releaseProvider = Promise.withResolvers<void>()
    const grammarStarted = Promise.withResolvers<void>()

    mockProviderRequests(buildProviderVerseResponse())
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
        async () => {
          providerStarted.resolve()
          await releaseProvider.promise
          return HttpResponse.json(buildProviderVerseResponse())
        },
      ),
    )
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment: 'prelive',
      origins: [origin],
      timeoutMs: totalBudgetMs,
      readMorphology: () => {
        grammarStarted.resolve()
        return new Promise<unknown>(() => {})
      },
    })

    const pending = handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v3/chapters/1/verses?include=words,grammar,lane,mufradat',
        {
          headers: { Origin: origin },
        },
      ),
    )
    await providerStarted.promise
    await vi.advanceTimersByTimeAsync(providerElapsedMs)
    releaseProvider.resolve()
    await grammarStarted.promise
    await vi.advanceTimersByTimeAsync(totalBudgetMs - providerElapsedMs)
    const response = await Promise.race([pending, Promise.resolve(null)])

    expect(response?.status).toBe(200)
    expect(
      VersePageSchema.parse(await response?.json()).items[0]?.words?.[0],
    ).toMatchObject({
      meaning: 'In (the) name',
      grammar: { status: 'temporarily_unavailable' },
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns meanings at the 200 ms grammar deadline when data never arrives', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const started = Promise.withResolvers<void>()
    const pending = mockProviderAndRequestVerses(buildProviderVerseResponse(), {
      readMorphology: async () => {
        started.resolve()
        return new Promise<unknown>(() => {})
      },
    })
    await started.promise
    await vi.advanceTimersByTimeAsync(199)
    expect(
      await Promise.race([
        pending.then(() => 'returned'),
        Promise.resolve('waiting'),
      ]),
    ).toBe('waiting')
    await vi.advanceTimersByTimeAsync(1)
    const winner = await Promise.race([pending, Promise.resolve(null)])
    expect(winner).not.toBeNull()
    expect(await winner?.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('marks grammar temporarily unavailable when the clock reaches the deadline before the timer fires', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: async () => {
          vi.setSystemTime(Date.now() + 200)
          return buildBismiChapter()
        },
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns word meanings with grammar temporarily unavailable when validation exceeds its budget', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const chapter = buildBismiChapter()
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: async () => ({
          ...chapter,
          get words() {
            vi.setSystemTime(Date.now() + 201)
            return chapter.words
          },
        }),
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('does not read grammar when a verse page has no selectable words', async () => {
  const readMorphology = vi.fn(async () => buildBismiChapter())
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(null),
    { readMorphology: readMorphology },
  )
  expect(await response.json()).toEqual({
    chapter: 1,
    items: [{ number: 1, arabic: 'بِسْمِ', translation: 'In the name' }],
    translationName: 'M.A.S. Abdel Haleem',
    nextPage: null,
  })
  expect(readMorphology).not.toHaveBeenCalled()
})

it('retains available analysis completed just before the grammar deadline', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: async () => {
          vi.setSystemTime(Date.now() + 199)
          return buildBismiChapter()
        },
      },
    )
    expect(await response.json()).toMatchObject({
      items: [{ words: [{ grammar: { status: 'available' } }] }],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns available grammar with null roots for the particle and its prefix', async () => {
  const chapter = importCorpus(
    '(1:7:8:1)\twa\tCONJ\tPREFIX|w:CONJ+\n(1:7:8:2)\tlaA\tNEG\tSTEM|POS:NEG|LEM:laA',
  ).chapters['1']
  const words = [
    ...Array.from({ length: 7 }, (_, index) =>
      buildProviderWord({ position: index + 1 }),
    ),
    { ...buildProviderWord({ position: 8 }), text_uthmani: 'وَلَا' },
  ]
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(words, { verse: 7 }),
    { readMorphology: async () => chapter },
  )
  const body = await response.json()
  expect(body.items[0].words[7].grammar).toMatchObject({
    status: 'available',
    segments: [
      { kind: 'prefix', root: null },
      { kind: 'stem', root: null, lemma: 'لَا' },
    ],
  })
})

it('withholds grammar when the authoritative word spelling differs from the corpus', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([
      { ...buildProviderWord(), text_uthmani: 'بسم' },
    ]),
    { readMorphology: async () => buildBismiChapter() },
  )
  expect(await response.json()).toMatchObject({
    items: [{ words: [{ arabic: 'بسم', grammar: { status: 'unavailable' } }] }],
  })
})
