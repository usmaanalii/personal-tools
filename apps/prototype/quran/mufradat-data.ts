import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import { getMufradatEntries } from '../src/features/quran/quran-api'

type ArticlePage = Awaited<ReturnType<typeof getMufradatEntries>>
export type MufradatResult = {
  readonly items: ArticlePage['items']
  readonly status: ArticlePage['status'] | 'unknown' | 'failed'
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
          cache.get(key) ??
          (await getMufradatEntries(query, signal).catch(() => null))

        signal.throwIfAborted()

        if (!result) return null

        cache.set(key, result)

        return result
      }),
    )

    const items = [
      ...new Map(
        results
          .flatMap((result) => result?.items ?? [])
          .map((entry) => [entry.id, entry]),
      ).values(),
    ]

    if (results.includes(null)) return { status: 'failed', items }

    if (
      results.some(
        (result) => result?.status === 'ambiguous' && !result.items.length,
      )
    )
      return { status: 'ambiguous', items }

    return { status: items.length ? 'available' : 'missing', items }
  }
}
