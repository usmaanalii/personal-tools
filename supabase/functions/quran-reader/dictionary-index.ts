import type { ExactDictionaryRequest } from '../../../packages/api-contracts/src/quran-dictionary-request.ts'
import type { LaneMatch } from '../../../packages/api-contracts/src/quran-lane.ts'
import { waitForSource } from './wait-for-source.ts'

type Lookup = {
  roots: Record<string, string[]>
  lemmas: Record<string, string[]>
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
    return {
      ids: rootIds,
      match: { kind: 'root', key: query.root },
    }
  }
  return { ids: [] }
}

export type LoadDictionaryIndex = (
  signal?: AbortSignal,
) => Promise<(query: ExactDictionaryRequest) => readonly string[]>
const dictionaryIndexBudgetMs = 200

export function cacheIndex<T>(
  load: () => Promise<T>,
  indexBudgetMs = dictionaryIndexBudgetMs,
): (signal?: AbortSignal) => Promise<T> {
  async function loadWithDeadline() {
    const expiresAt = Date.now() + indexBudgetMs
    const timeout = new Error('Index deadline exceeded')
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(timeout), indexBudgetMs)
    })
    try {
      const index = await Promise.race([load(), deadline])
      if (Date.now() >= expiresAt) throw timeout
      return index
    } finally {
      clearTimeout(timer)
    }
  }

  let pending: Promise<T> | undefined
  return async (signal) => {
    signal?.throwIfAborted()
    pending ??= loadWithDeadline().catch((error) => {
      pending = undefined
      throw error
    })
    return waitForSource(pending, signal)
  }
}
