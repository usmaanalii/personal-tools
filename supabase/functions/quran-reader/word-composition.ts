import { dictionaryLookups } from '../../../packages/api-contracts/src/dictionary-lookups.ts'
import { ExactDictionaryRequestSchema } from '../../../packages/api-contracts/src/quran-dictionary-request.ts'
import {
  type WordDetailsQuery,
  WordDetailsResponseSchema,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import { InvalidLaneCursor } from './bundled-lane.ts'
import { InvalidMufradatCursor } from './bundled-mufradat.ts'
import type { DictionaryReaders } from './dictionary-http.ts'
import { type MorphologyReader, readWordGrammar } from './morphology.ts'
import type { createQuranFoundation } from './quran-foundation.ts'
import { waitForSource } from './wait-for-source.ts'

export class InvalidWordContinuation extends Error {}
const dictionaryBudgetMs = 500

export function createWordReader({
  readWord,
  readMorphology,
  lane,
  mufradat,
  timeoutMs,
}: DictionaryReaders & {
  readWord: ReturnType<typeof createQuranFoundation>['readWord']
  readMorphology?: MorphologyReader
  timeoutMs: number
}) {
  return async (input: WordDetailsQuery, requestSignal: AbortSignal) => {
    const signal = AbortSignal.any([
      requestSignal,
      AbortSignal.timeout(timeoutMs),
    ])
    signal.throwIfAborted()
    const word = await waitForSource(readWord(input, signal), signal)
    const includes = input.include ?? []
    const grammar = includes.length
      ? await readWordGrammar(word, signal, readMorphology)
      : undefined
    const lookups = dictionaryLookups(grammar).filter(
      (query) => ExactDictionaryRequestSchema.safeParse(query).success,
    )
    const lookupOverflow = lookups.length > 12

    async function dictionary<T>(
      selected: number | undefined,
      cursor: string | undefined,
      read:
        | ((query: (typeof lookups)[number], signal: AbortSignal) => Promise<T>)
        | undefined,
    ) {
      if (lookupOverflow || grammar?.status === 'temporarily_unavailable')
        return { status: 'temporarily_unavailable' as const, lookups: [] }
      const lookup = selected ?? 0
      const query = lookups[lookup]
      if (!query && (selected !== undefined || cursor))
        throw new InvalidWordContinuation()
      if (!query) return { status: 'missing' as const, lookups }
      if (!read)
        return { status: 'temporarily_unavailable' as const, lookups, lookup }
      const sourceSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(dictionaryBudgetMs),
      ])
      try {
        sourceSignal.throwIfAborted()
        return {
          ...(await waitForSource(read(query, sourceSignal), sourceSignal)),
          lookups,
          lookup,
        }
      } catch (cause) {
        if (
          cause instanceof InvalidLaneCursor ||
          cause instanceof InvalidMufradatCursor
        )
          throw new InvalidWordContinuation()
        return { status: 'temporarily_unavailable' as const, lookups, lookup }
      }
    }

    const [laneResult, mufradatResult] = await Promise.all([
      includes.includes('lane')
        ? dictionary(
            input.laneLookup,
            input.laneCursor,
            lane &&
              (async (query, sourceSignal) => {
                const { entries, entryIds, revision, nextCursor } =
                  await lane.page(
                    { ...query, cursor: input.laneCursor },
                    sourceSignal,
                  )
                if (!entryIds.length) return { status: 'missing' }
                const match = entries.find((entry) => entry.match)?.match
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
      includes.includes('mufradat')
        ? dictionary(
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
      grammar: includes.includes('grammar')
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
