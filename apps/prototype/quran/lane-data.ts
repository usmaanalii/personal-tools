import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import type { LaneResponse } from '@scratch-pages/api-contracts/quran-lane'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import { getLaneEntries } from '../src/features/quran/quran-api'

export type LaneResult = LaneResponse['entries'][number]
export type LaneResults = {
  readonly items: readonly LaneResult[]
  readonly more?: boolean
  readonly unknown?: boolean
}

export function createLaneReader() {
  const cache = new Map<string, LaneResponse['entries']>()

  return async (word: QuranWord, signal: AbortSignal): Promise<LaneResults> => {
    const results = await Promise.all(
      dictionaryLookups(word.grammar).map(async (query) => {
        const key = JSON.stringify(query)
        const entries =
          cache.get(key) ?? (await getLaneEntries(query, signal)).entries

        if (entries.every((item) => item.entry)) cache.set(key, entries)

        return entries
      }),
    )

    return {
      items: [
        ...new Map(results.flat().map((item) => [item.id, item])).values(),
      ],
    }
  }
}
