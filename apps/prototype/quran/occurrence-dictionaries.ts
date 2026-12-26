import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import {
  getWordOccurrence,
  InvalidQuranCursor,
} from '../src/features/quran/quran-api'
import type { MufradatResult } from './mufradat-data'
import { dictionaryPanelKey } from './use-dictionary-lookup'

type Details = Awaited<ReturnType<typeof getWordOccurrence>>
type Source = 'lane' | 'mufradat'

function distinctEntries<T extends { readonly id: string }>(
  items: readonly T[],
) {
  return [...new Map(items.map((item) => [item.id, item])).values()]
}

function getNext(page: NonNullable<Details[Source]>) {
  if ('nextCursor' in page && page.nextCursor)
    return { lookup: page.lookup, cursor: page.nextCursor }

  const lookup = (page.lookup ?? 0) + 1

  return lookup < page.lookups.length ? { lookup, cursor: undefined } : null
}

export function createOccurrenceDictionaries() {
  const first = new Map<string, Details>()

  function createReader<S extends Source>(source: S) {
    const loaded = new Map<string, readonly NonNullable<Details[S]>[]>()

    return async (word: QuranWord, signal: AbortSignal, advance: boolean) => {
      const key = dictionaryPanelKey(word)
      const pages = loaded.get(key) ?? []
      const last = pages.at(-1)
      const next = last && getNext(last)

      if (last && (!advance || !next)) return { pages, more: Boolean(next) }

      const cached = first.get(key)
      async function requestPage() {
        if (!advance && cached) return { response: cached, previous: pages }

        try {
          const response = await getWordOccurrence(word, signal, {
            include: cached ? [source] : ['lane', 'mufradat'],
            ...(source === 'lane'
              ? { laneLookup: next?.lookup, laneCursor: next?.cursor }
              : { mufradatLookup: next?.lookup, mufradatCursor: next?.cursor }),
          })

          return { response, previous: pages }
        } catch (error) {
          if (!next || !(error instanceof InvalidQuranCursor)) throw error

          const response = await getWordOccurrence(word, signal, {
            include: [source],
          })

          return { response, previous: [] }
        }
      }

      const { response, previous } = await requestPage()

      signal.throwIfAborted()

      if (!cached) first.set(key, response)

      const page = response[source]

      if (!page) throw new Error('Missing dictionary result')

      const expectedLookup = previous.length ? next?.lookup : 0

      if ((page.lookup ?? 0) !== expectedLookup)
        throw new Error('Unexpected dictionary lookup')

      if (
        'revision' in page &&
        previous.some(
          (prior) => 'revision' in prior && prior.revision !== page.revision,
        )
      )
        throw new Error('Dictionary revision changed')

      if (
        'nextCursor' in page &&
        page.nextCursor &&
        previous.some(
          (prior) =>
            'nextCursor' in prior &&
            prior.lookup === page.lookup &&
            prior.nextCursor === page.nextCursor,
        )
      )
        throw new Error('Repeated dictionary cursor')

      if (page.status === 'temporarily_unavailable' && !('items' in page))
        throw new Error('Dictionary temporarily unavailable')

      const updated = [...previous, page]

      if (page.status === 'temporarily_unavailable')
        return { pages: updated, more: false }

      loaded.set(key, updated)

      return { pages: updated, more: Boolean(getNext(page)) }
    }
  }

  const lane = createReader('lane')
  const mufradat = createReader('mufradat')

  return {
    async lane(word: QuranWord, signal: AbortSignal, advance = false) {
      if (!word.grammar) return { items: [] }

      const { pages, more } = await lane(word, signal, advance)
      const items = pages.flatMap((page) => {
        if (!('items' in page)) return []

        return page.items.map((item) => ({
          id: item.id,
          entry: 'status' in item ? null : item,
          match: item.match ?? page.match,
        }))
      })

      return {
        items: distinctEntries(items),
        more,
        unknown: pages.some((page) => page.status === 'unknown'),
      }
    },
    async mufradat(
      word: QuranWord,
      signal: AbortSignal,
      advance = false,
    ): Promise<MufradatResult> {
      const { pages, more } = await mufradat(word, signal, advance)
      const items = pages.flatMap((page) => ('items' in page ? page.items : []))

      if (pages.some((page) => page.status === 'unknown'))
        return { status: 'unknown', items }

      if (pages.some((page) => page.status === 'ambiguous'))
        return { status: 'ambiguous', items: distinctEntries(items), more }

      return {
        status: items.length ? 'available' : 'missing',
        items: distinctEntries(items),
        more,
      }
    },
  }
}
