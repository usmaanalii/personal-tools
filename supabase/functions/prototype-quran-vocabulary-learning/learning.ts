import type { loadVocabularyIndex } from '../prototype-vocabulary-identities/batch.ts'
import type { createLearningStorage } from './storage.ts'

type LearningSources = {
  readonly loadIndex: () => ReturnType<typeof loadVocabularyIndex>
  readonly loadMeanings: () => Promise<Readonly<Record<string, string>>>
}

export class OccurrenceUnavailable extends Error {}
export class RemovalChanged extends Error {}

export function createLearningOperations(
  { loadIndex, loadMeanings }: LearningSources,
  storage: ReturnType<typeof createLearningStorage>,
) {
  async function resolve(occurrence: string) {
    const { entries, identityVersion } = await loadIndex()
    const key = entries[occurrence]

    if (!key) throw new OccurrenceUnavailable()

    return { key, identityVersion }
  }

  async function withMeanings(
    rows: Awaited<ReturnType<typeof storage.listRows>>,
  ) {
    if (rows.length === 0) return []

    const meanings = await loadMeanings()

    return rows.map(({ identity_key, occurrence, learned_at }) => ({
      identityKey: identity_key,
      occurrence,
      learnedAt: learned_at,
      meaning: meanings[occurrence]?.trim() || null,
    }))
  }

  return {
    async library(authorization: string, ownerId: string) {
      return withMeanings(await storage.listRows(authorization, ownerId))
    },
    async libraryPage(
      authorization: string,
      limit: number,
      afterKey: string | null,
    ) {
      const { rows, total_learned } = await storage.libraryPage(
        authorization,
        limit,
        afterKey,
      )
      const page = rows.slice(0, limit)

      return {
        items: await withMeanings(page),
        totalLearned: total_learned,
        nextKey:
          rows.length > limit ? (page.at(-1)?.identity_key ?? null) : null,
      }
    },
    async status(authorization: string, occurrences: readonly string[]) {
      const { entries } = await loadIndex()
      const candidates = [
        ...new Set(
          occurrences.flatMap((occurrence) => {
            const key = entries[occurrence]

            return key ? [key] : []
          }),
        ),
      ]
      const known = new Set(await storage.knownKeys(authorization, candidates))

      return occurrences.map((occurrence) => {
        const key = entries[occurrence]
        const status = !key
          ? 'unresolved'
          : known.has(key)
            ? 'known'
            : 'unknown'

        return { occurrence, status }
      })
    },
    async learn(ownerId: string, occurrence: string) {
      const { key, identityVersion } = await resolve(occurrence)
      const meanings = await loadMeanings()

      if (!meanings[occurrence]?.trim()) throw new OccurrenceUnavailable()

      return storage.learn(ownerId, key, identityVersion, occurrence)
    },
    async remove(ownerId: string, occurrence: string) {
      const { key } = await resolve(occurrence)

      return { removalId: await storage.remove(ownerId, key) }
    },
    async undo(ownerId: string, occurrence: string, removalId: string) {
      const { key } = await resolve(occurrence)
      const restored = await storage.undo(ownerId, key, removalId)

      if (!restored) throw new RemovalChanged()

      return restored
    },
  }
}
