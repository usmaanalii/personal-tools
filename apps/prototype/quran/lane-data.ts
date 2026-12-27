import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import type { LaneResponse } from '@scratch-pages/api-contracts/quran-lane'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import { getLaneEntries } from '../src/features/quran/quran-api'

export type LaneResult = LaneResponse['entries'][number]
export type LaneResults = {
  readonly items: readonly LaneResult[]
  readonly partial?: boolean
  readonly more?: boolean
  readonly unknown?: boolean
  readonly ambiguous?: boolean
}

export function createLaneReader() {
  const cache = new Map<string, LaneResponse['entries']>()

  return async (word: QuranWord, signal: AbortSignal): Promise<LaneResults> => {
    const results = await Promise.all(
      dictionaryLookups(word.grammar).map(async (query) => {
        const key = JSON.stringify(query)
        const cached = cache.get(key)

        if (cached) return cached

        const result = await getLaneEntries(query, signal).catch(() => null)
        signal.throwIfAborted()

        if (!result) return null

        if (result.entries.every((item) => item.entry))
          cache.set(key, result.entries)

        return result.entries
      }),
    )

    const entries = results.flatMap((result) => result ?? [])
    const partial = results.includes(null)

    if (partial && !entries.length) throw new Error('Lane lookup failed')

    return {
      items: [...new Map(entries.map((item) => [item.id, item])).values()],
      partial,
    }
  }
}
