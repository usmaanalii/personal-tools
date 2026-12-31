import {
  WordGrammarSchema,
  type QuranWord,
  type VersesResponse,
  type WordGrammar,
} from '../../../packages/api-contracts/src/quran-reading.ts'
import { dictionaryLookups } from '../../../packages/api-contracts/src/dictionary-lookups.ts'
import { lookupMorphology, MorphologyChapterSchema } from './morphology-data.ts'
import { waitForSource } from './wait-for-source.ts'

export type MorphologyReader = (
  chapter: number,
  signal: AbortSignal,
) => Promise<unknown>
const grammarBudgetMs = 200
type PendingChapter = ReturnType<typeof startChapterRead>
const pendingChapters = new WeakMap<
  MorphologyReader,
  Map<number, PendingChapter>
>()

function startChapterRead(
  readChapter: MorphologyReader,
  chapter: number,
  expiresAt: number,
) {
  const controller = new AbortController()

  async function load() {
    const timer = setTimeout(() => controller.abort(), grammarBudgetMs)

    try {
      const { signal } = controller
      const raw = await waitForSource(readChapter(chapter, signal), signal)

      if (Date.now() >= expiresAt) throw new Error('Grammar budget exceeded')

      return MorphologyChapterSchema.parse(raw)
    } finally {
      clearTimeout(timer)
    }
  }

  return { controller, work: load(), readers: new Set<AbortSignal>() }
}

async function readValidatedChapter(
  readChapter: MorphologyReader,
  chapter: number,
  signal: AbortSignal,
  expiresAt: number,
) {
  const pending =
    pendingChapters.get(readChapter) ?? new Map<number, PendingChapter>()
  const shared =
    pending.get(chapter) ?? startChapterRead(readChapter, chapter, expiresAt)

  shared.readers.add(signal)
  pending.set(chapter, shared)
  pendingChapters.set(readChapter, pending)

  try {
    return await waitForSource(shared.work, signal)
  } finally {
    shared.readers.delete(signal)

    if (shared.readers.size === 0) pending.delete(chapter)
    if (signal.aborted && shared.readers.size === 0) shared.controller.abort()
  }
}

function corpusAvailability(
  grammar: WordGrammar,
): NonNullable<QuranWord['availability']> {
  switch (grammar.status) {
    case 'temporarily_unavailable':
      return {
        corpus: 'temporarily_unavailable',
        lane: 'unknown',
        mufradat: 'unknown',
      }
    case 'unavailable':
      return { corpus: 'missing', lane: 'unknown', mufradat: 'unknown' }
    case 'available':
      return dictionaryLookups(grammar).length > 0
        ? { corpus: 'lexical', lane: 'unknown', mufradat: 'unknown' }
        : { corpus: 'grammar_only', lane: 'missing', mufradat: 'missing' }
  }
}

function withGrammar(
  page: VersesResponse,
  grammarFor: (word: QuranWord) => WordGrammar,
): VersesResponse {
  return {
    ...page,
    verses: page.verses.map((verse) => ({
      ...verse,
      ...(verse.words
        ? {
            words: verse.words.map((word) => {
              const grammar = grammarFor(word)

              return {
                ...word,
                grammar,
                availability: corpusAvailability(grammar),
              }
            }),
          }
        : {}),
    })),
  }
}

async function withMorphology<T>(
  chapter: number,
  requestSignal: AbortSignal,
  readChapter: MorphologyReader,
  apply: (grammarFor: (word: QuranWord) => WordGrammar) => T,
): Promise<T> {
  const expiresAt = Date.now() + grammarBudgetMs
  const controller = new AbortController()
  const signal = AbortSignal.any([requestSignal, controller.signal])
  const timer = setTimeout(() => controller.abort(), grammarBudgetMs)

  try {
    signal.throwIfAborted()
    const morphology = await readValidatedChapter(
      readChapter,
      chapter,
      signal,
      expiresAt,
    )

    if (Date.now() >= expiresAt) throw new Error('Grammar budget exceeded')

    const enriched = apply((word) => {
      const analysis = lookupMorphology(morphology, word)
      if (!analysis) return { status: 'unavailable' }

      return WordGrammarSchema.parse({
        status: 'available',
        segments: analysis.segments,
      })
    })

    if (Date.now() >= expiresAt) throw new Error('Grammar budget exceeded')
    return enriched
  } catch {
    return apply(() => ({ status: 'temporarily_unavailable' }))
  } finally {
    clearTimeout(timer)
  }
}

export async function enrichGrammar(
  page: VersesResponse,
  chapter: number,
  requestSignal: AbortSignal,
  readChapter?: MorphologyReader,
) {
  if (!readChapter || !page.verses.some((verse) => verse.words?.length))
    return page
  return withMorphology(chapter, requestSignal, readChapter, (grammarFor) =>
    withGrammar(page, grammarFor),
  )
}

export function readWordGrammar(
  word: QuranWord,
  signal: AbortSignal,
  readChapter?: MorphologyReader,
): Promise<WordGrammar> {
  if (!readChapter)
    return Promise.resolve({ status: 'temporarily_unavailable' })
  return withMorphology(word.chapter, signal, readChapter, (grammarFor) =>
    grammarFor(word),
  )
}
