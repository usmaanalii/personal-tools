import type { VersesResponse } from '../../../packages/api-contracts/src/quran-reading.ts'
import type { ExactDictionaryRequest } from '../../../packages/api-contracts/src/quran-dictionary-request.ts'
import { dictionaryLookups } from '../../../packages/api-contracts/src/dictionary-lookups.ts'
import type { LoadDictionaryIndex } from './dictionary-index.ts'

type DictionaryLookup = Awaited<ReturnType<LoadDictionaryIndex>>
export type DictionarySource = { readonly loadIndex?: LoadDictionaryIndex }

async function loadDictionaryLookup(
  signal: AbortSignal,
  source?: DictionarySource,
) {
  try {
    return await source?.loadIndex?.(signal)
  } catch {
    return 'temporarily_unavailable' as const
  }
}

function dictionaryAvailability(
  queries: ExactDictionaryRequest[] | undefined,
  lookup: DictionaryLookup | 'temporarily_unavailable' | undefined,
) {
  if (lookup === 'temporarily_unavailable') return lookup
  if (!lookup || !queries) return 'unknown'
  const count = new Set(queries.flatMap((query) => lookup(query))).size
  if (count > 1) return 'multiple'
  return count === 1 ? 'indexed' : 'missing'
}

export async function enrichDictionaryAvailability(
  page: VersesResponse,
  signal: AbortSignal,
  laneSource?: DictionarySource,
  mufradatSource?: DictionarySource,
): Promise<VersesResponse> {
  if (
    !page.verses.some((verse) =>
      verse.words?.some((word) => word.availability?.corpus === 'lexical'),
    )
  )
    return page
  const [lane, mufradat] = await Promise.all([
    loadDictionaryLookup(signal, laneSource),
    loadDictionaryLookup(signal, mufradatSource),
  ])
  return {
    ...page,
    verses: page.verses.map((verse) => ({
      ...verse,
      ...(verse.words && {
        words: verse.words.map((word) => {
          if (word.availability?.corpus !== 'lexical') return word
          const queries =
            word.grammar?.status === 'available'
              ? dictionaryLookups(word.grammar)
              : undefined
          return {
            ...word,
            availability: {
              ...word.availability,
              lane: dictionaryAvailability(queries, lane),
              mufradat: dictionaryAvailability(queries, mufradat),
            },
          }
        }),
      }),
    })),
  }
}
