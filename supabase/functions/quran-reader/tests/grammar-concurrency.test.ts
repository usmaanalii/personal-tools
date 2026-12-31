import { expect, it, vi } from 'vitest'
import {
  VersesResponseSchema,
  WordSchema,
} from '../../../../packages/api-contracts/src/quran-reading.ts'
import {
  enrichGrammar,
  type MorphologyReader,
  readWordGrammar,
} from '../morphology.ts'
import { buildBismiChapter } from './test-utils/morphology-fixtures'

function buildWord() {
  return WordSchema.parse({
    chapter: 1,
    verse: 1,
    position: 1,
    arabic: 'بِسْمِ',
    meaning: 'In (the) name',
    transliteration: "bis'mi",
  })
}

it('returns grammar for a page and word from one concurrent chapter read and validation', async () => {
  const word = buildWord()
  const page = VersesResponseSchema.parse({
    verses: [
      {
        number: 1,
        arabic: word.arabic,
        translationHtml: 'In the name',
        words: [word],
      },
    ],
    translationName: 'English',
    nextPage: null,
  })

  const chapter = buildBismiChapter()
  const readWords = vi.fn(() => chapter.words)
  const readChapter = vi.fn(async () => ({
    ...chapter,
    get words() {
      return readWords()
    },
  }))

  const [verses, grammar] = await Promise.all([
    enrichGrammar(
      page,
      word.chapter,
      new AbortController().signal,
      readChapter,
    ),
    readWordGrammar(word, new AbortController().signal, readChapter),
  ])

  expect(grammar).toMatchObject({
    status: 'available',
    segments: [{ kind: 'prefix' }, { kind: 'stem' }],
  })
  expect(verses.verses[0]?.words?.[0]?.grammar).toEqual(grammar)
  expect(readChapter).toHaveBeenCalledTimes(1)
  expect(readWords).toHaveBeenCalledTimes(1)
})

it('returns grammar to the remaining reader when the first request is cancelled', async () => {
  const word = buildWord()
  const chapter = Promise.withResolvers<unknown>()
  const readChapter = vi.fn(() => chapter.promise)
  const first = new AbortController()

  const cancelled = readWordGrammar(word, first.signal, readChapter)
  const remaining = readWordGrammar(
    word,
    new AbortController().signal,
    readChapter,
  )
  first.abort()
  const result = await cancelled
  chapter.resolve(buildBismiChapter())

  expect(result).toEqual({ status: 'temporarily_unavailable' })
  expect(await remaining).toMatchObject({ status: 'available' })
  expect(readChapter).toHaveBeenCalledTimes(1)
})

it('stops the abandoned chapter read and returns fresh grammar on retry', async () => {
  const word = buildWord()
  const first = new AbortController()
  const source = Promise.withResolvers<AbortSignal>()
  const readChapter = vi
    .fn<MorphologyReader>(async () => buildBismiChapter())
    .mockImplementationOnce(async (_, signal) => {
      source.resolve(signal)

      return new Promise<never>(() => {})
    })

  const request = readWordGrammar(word, first.signal, readChapter)
  const sharedSignal = await source.promise
  first.abort()
  await request

  expect(sharedSignal.aborted).toBe(true)
  expect(
    await readWordGrammar(word, new AbortController().signal, readChapter),
  ).toMatchObject({ status: 'available' })
})

it('releases a completed read without cancelling it and checks the next chapter snapshot', async () => {
  const word = buildWord()
  const completed = Promise.withResolvers<AbortSignal>()
  const readChapter = vi
    .fn<MorphologyReader>(async () => null)
    .mockImplementationOnce(async (_, signal) => {
      completed.resolve(signal)

      return buildBismiChapter()
    })

  const first = await readWordGrammar(
    word,
    new AbortController().signal,
    readChapter,
  )
  const second = await readWordGrammar(
    word,
    new AbortController().signal,
    readChapter,
  )

  expect(first.status).toBe('available')
  expect((await completed.promise).aborted).toBe(false)
  expect(second.status).toBe('temporarily_unavailable')
})

it('returns temporarily unavailable grammar to both readers at 200 ms and loads a fresh chapter on retry', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const word = buildWord()
  const readChapter = vi
    .fn<MorphologyReader>(async () => buildBismiChapter())
    .mockImplementationOnce(() => new Promise<never>(() => {}))

  const request = () =>
    readWordGrammar(word, new AbortController().signal, readChapter)

  const results = Promise.all([request(), request()])
  await vi.advanceTimersByTimeAsync(199)
  expect(await Promise.race([results, Promise.resolve('pending')])).toBe(
    'pending',
  )

  await vi.advanceTimersByTimeAsync(1)

  expect(await results).toEqual([
    { status: 'temporarily_unavailable' },
    { status: 'temporarily_unavailable' },
  ])
  expect(await request()).toMatchObject({ status: 'available' })
  expect(readChapter).toHaveBeenCalledTimes(2)
})

it('keeps a malformed chapter separate from a different chapter and a second source', async () => {
  const word = buildWord()
  const other = WordSchema.parse({ ...word, chapter: 2 })
  const readChapter: MorphologyReader = async (chapter) =>
    chapter === word.chapter ? buildBismiChapter() : null

  const signal = new AbortController().signal
  const results = await Promise.all([
    readWordGrammar(word, signal, readChapter),
    readWordGrammar(other, signal, readChapter),
    readWordGrammar(word, signal, async () => null),
  ])

  expect(results).toMatchObject([
    { status: 'available' },
    { status: 'temporarily_unavailable' },
    { status: 'temporarily_unavailable' },
  ])
})
