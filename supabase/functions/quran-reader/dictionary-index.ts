import type { ExactDictionaryRequest } from '../../../packages/api-contracts/src/quran-dictionary-request.ts'
import type { LaneMatch } from '../../../packages/api-contracts/src/quran-lane.ts'
import { readerTimeoutMs, waitForSource } from './wait-for-source.ts'

type Lookup = {
  roots: Record<string, string[]>
  lemmas: Record<string, string[]>
  preferred?: Record<string, string[]> | undefined
}

export function selectEntries(
  query: ExactDictionaryRequest,
  lookup: Lookup,
): { ids: string[]; match?: LaneMatch } {
  const lemmaIds =
    query.lemma && Object.hasOwn(lookup.lemmas, query.lemma)
      ? lookup.lemmas[query.lemma]
      : undefined

  if (query.lemma && lemmaIds) {
    return {
      ids: lemmaIds,
      match: { kind: 'lemma', key: query.lemma },
    }
  }
  const rootIds =
    query.root && Object.hasOwn(lookup.roots, query.root)
      ? lookup.roots[query.root]
      : undefined

  if (query.root && rootIds) {
    const preferred = new Set(
      query.lemma &&
        lookup.preferred &&
        Object.hasOwn(lookup.preferred, query.lemma)
        ? lookup.preferred[query.lemma]
        : undefined,
    )

    return {
      ids: preferred.size
        ? rootIds.toSorted(
            (a, b) => Number(preferred.has(b)) - Number(preferred.has(a)),
          )
        : rootIds,
      match: { kind: 'root', key: query.root },
    }
  }
  return { ids: [] }
}

export type LoadDictionaryIndex = (
  signal?: AbortSignal,
) => Promise<(query: ExactDictionaryRequest) => readonly string[]>
const availabilityBudgetMs = 200

export function cacheIndex<T>(load: () => Promise<T>) {
  async function withDeadline(work: Promise<T>, budgetMs: number) {
    const expiresAt = Date.now() + budgetMs
    const timeout = new Error('Index deadline exceeded')
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(timeout), budgetMs)
    })

    try {
      const index = await Promise.race([work, deadline])

      if (Date.now() >= expiresAt) throw timeout

      return index
    } finally {
      clearTimeout(timer)
    }
  }

  function startLoad() {
    const work = withDeadline(load(), readerTimeoutMs).catch((error) => {
      if (pending?.work === work) pending = undefined

      throw error
    })

    return { work, requestedDirectly: false }
  }

  let pending: ReturnType<typeof startLoad> | undefined

  async function read(signal?: AbortSignal) {
    signal?.throwIfAborted()
    pending ??= startLoad()

    if (!pending.requestedDirectly)
      pending = { ...pending, requestedDirectly: true }

    return waitForSource(pending.work, signal)
  }

  async function readAvailability(signal?: AbortSignal) {
    signal?.throwIfAborted()
    pending ??= startLoad()
    const current = pending

    const hint = withDeadline(current.work, availabilityBudgetMs).catch(
      (error) => {
        if (!current.requestedDirectly && pending === current)
          pending = undefined

        throw error
      },
    )

    return waitForSource(hint, signal)
  }

  return { read, readAvailability }
}
