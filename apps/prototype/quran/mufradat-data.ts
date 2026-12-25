import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import { getMufradatEntries } from '../src/features/quran/quran-api'

type ArticlePage = Awaited<ReturnType<typeof getMufradatEntries>>
export type MufradatResult = {
  readonly items: ArticlePage['items']
  readonly status: ArticlePage['status'] | 'unknown'
  readonly more?: boolean
}

export function createMufradatReader() {
  const cache = new Map<string, ArticlePage>()

  return async (
    word: QuranWord,
    signal: AbortSignal,
  ): Promise<MufradatResult> => {
    const results = await Promise.all(
      dictionaryLookups(word.grammar).map(async (query) => {
        const key = JSON.stringify(query)
        const result =
          cache.get(key) ?? (await getMufradatEntries(query, signal))

        signal.throwIfAborted()
        cache.set(key, result)

        return result
      }),
    )
    const unresolved = results.find(
      ({ status, items }) => status === 'ambiguous' && items.length === 0,
    )
    if (unresolved) return unresolved

    const items = [
      ...new Map(
        results
          .flatMap((result) => result.items)
          .map((entry) => [entry.id, entry]),
      ).values(),
    ]

    return { status: items.length ? 'available' : 'missing', items }
  }
}
