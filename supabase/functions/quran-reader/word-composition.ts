import type { z } from 'zod'
import { dictionaryLookups } from '../../../packages/api-contracts/src/dictionary-lookups.ts'
import { ExactDictionaryRequestSchema } from '../../../packages/api-contracts/src/quran-dictionary-request.ts'
import {
  WordDetailsResponseSchema,
  type WordOccurrenceQuerySchema,
  type WordReference,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import {
  InvalidDictionaryCursor,
  type DictionaryPages,
} from './dictionary-pages.ts'
import { occurrenceKey } from '../../../packages/api-contracts/src/quran-reading.ts'
import { ReaderContentNotFound, type ReadWord } from './reader-content.ts'
import { type MorphologyReader, readWordGrammar } from './morphology.ts'
import { waitForSource } from './wait-for-source.ts'

export class InvalidWordContinuation extends Error {}
const dictionaryBudgetMs = 500
type WordReadInput = WordReference & z.output<typeof WordOccurrenceQuerySchema>

export function createWordReader({
  readWord,
  readMorphology,
  lane,
  mufradat,
  timeoutMs,
}: DictionaryPages & {
  readWord: ReadWord
  readMorphology?: MorphologyReader
  timeoutMs: number
}) {
  return async (input: WordReadInput, requestSignal: AbortSignal) => {
    const signal = AbortSignal.any([
      requestSignal,
      AbortSignal.timeout(timeoutMs),
    ])
    signal.throwIfAborted()
    const { chapter, verse, position } = input
    const word = await waitForSource(
      readWord({ chapter, verse, position }, signal),
      signal,
    )

    if (
      occurrenceKey(word) !== occurrenceKey(input) ||
      (input.arabic !== undefined &&
        input.arabic.normalize('NFC') !== word.arabic.normalize('NFC'))
    )
      throw new ReaderContentNotFound()

    const requestedWordFields = input.include ?? []
    const grammar = requestedWordFields.length
      ? await readWordGrammar(word, signal, readMorphology)
      : undefined
    const lookups = dictionaryLookups(grammar).filter(
      (query) => ExactDictionaryRequestSchema.safeParse(query).success,
    )
    const lookupOverflow = lookups.length > 12

    async function readDictionary<T>(
      selectedLookupIndex: number | undefined,
      cursor: string | undefined,
      read:
        | ((query: (typeof lookups)[number], signal: AbortSignal) => Promise<T>)
        | undefined,
    ) {
      if (lookupOverflow || grammar?.status === 'temporarily_unavailable')
        return { status: 'temporarily_unavailable' as const, lookups: [] }
      if (grammar?.status === 'unavailable')
        return { status: 'unknown' as const, lookups: [] }
      const lookupIndex = selectedLookupIndex ?? 0
      const query = lookups[lookupIndex]
      if (!query && (selectedLookupIndex !== undefined || cursor))
        throw new InvalidWordContinuation()
      if (!query) return { status: 'missing' as const, lookups }
      if (!read)
        return {
          status: 'temporarily_unavailable' as const,
          lookups,
          lookup: lookupIndex,
        }
      const sourceSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(dictionaryBudgetMs),
      ])
      try {
        sourceSignal.throwIfAborted()
        return {
          ...(await waitForSource(read(query, sourceSignal), sourceSignal)),
          lookups,
          lookup: lookupIndex,
        }
      } catch (cause) {
        if (cause instanceof InvalidDictionaryCursor)
          throw new InvalidWordContinuation()
        return {
          status: 'temporarily_unavailable' as const,
          lookups,
          lookup: lookupIndex,
        }
      }
    }

    const [laneResult, mufradatResult] = await Promise.all([
      requestedWordFields.includes('lane')
        ? readDictionary(
            input.laneLookup,
            input.laneCursor,
            lane &&
              (async (query, sourceSignal) => {
                const {
                  entries,
                  entryIds,
                  revision,
                  nextCursor,
                  match: pageMatch,
                } = await lane.page(
                  { ...query, cursor: input.laneCursor },
                  sourceSignal,
                )
                if (!entryIds.length) return { status: 'missing' }
                const match =
                  entries.find((entry) => entry.match)?.match ?? pageMatch
                if (!match) return { status: 'temporarily_unavailable' }
                return {
                  entries,
                  total: entryIds.length,
                  revision,
                  nextCursor,
                  match,
                  status: entries.some(({ entry }) => !entry)
                    ? 'temporarily_unavailable'
                    : entryIds.length > 1
                      ? 'ambiguous'
                      : 'available',
                }
              }),
          )
        : undefined,
      requestedWordFields.includes('mufradat')
        ? readDictionary(
            input.mufradatLookup,
            input.mufradatCursor,
            mufradat &&
              (async (query, sourceSignal) => {
                const page = await mufradat.page(
                  query,
                  input.mufradatCursor,
                  sourceSignal,
                )
                if (!page.total) return { status: 'missing' }
                return {
                  ...page,
                  status: page.total > 1 ? 'ambiguous' : 'available',
                }
              }),
          )
        : undefined,
    ])
    requestSignal.throwIfAborted()
    return WordDetailsResponseSchema.parse({
      word,
      translation: {
        source: 'Quran Foundation',
        language: 'en',
        ...(word.meaning === null
          ? { status: 'missing' }
          : { status: 'available', meaning: word.meaning }),
      },
      grammar: requestedWordFields.includes('grammar')
        ? { source: 'Quranic Arabic Corpus 0.4', result: grammar }
        : undefined,
      lane: laneResult && {
        source: 'Lane’s Arabic-English Lexicon',
        ...laneResult,
      },
      mufradat: mufradatResult && {
        source: 'Al-Mufradāt (OpenITI)',
        ...mufradatResult,
      },
    })
  }
}
