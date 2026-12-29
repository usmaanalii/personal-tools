import type { createLearningStorage } from './storage.ts'
import type { VocabularyIndex } from '../_shared/vocabulary-index.ts'
import type { VocabularyLibraryEntry } from '../../../packages/api-contracts/src/quran-vocabulary.ts'

type LearnedWord = Pick<VocabularyLibraryEntry, 'occurrence' | 'learnedAt'>
type LibraryRow = Omit<VocabularyLibraryEntry, 'meaning'>

type LearningStore = {
  readonly getPracticeWords: ReturnType<
    typeof createLearningStorage
  >['getPracticeWords']
  readonly libraryPage: (
    limit: number,
    afterKey: string | null,
  ) => Promise<{
    readonly rows: readonly LibraryRow[]
    readonly totalLearned: number
  }>
  readonly knownKeys: (
    candidates: readonly string[],
  ) => Promise<readonly string[]>
  readonly learn: (
    key: string,
    version: number,
    occurrence: string,
  ) => Promise<LearnedWord>
  readonly remove: (key: string) => Promise<string | null>
  readonly undo: (key: string, removalId: string) => Promise<LearnedWord | null>
}

type LearningSources = {
  readonly loadIndex: () => Promise<VocabularyIndex>
  readonly loadMeanings: () => Promise<Readonly<Record<string, string>>>
}

export class OccurrenceUnavailable extends Error {}
export class RemovalChanged extends Error {}

export function createLearningOperations(
  { loadIndex, loadMeanings }: LearningSources,
  storage: LearningStore,
) {
  async function resolve(occurrence: string) {
    const { entries, identityVersion } = await loadIndex()
    const key = entries[occurrence]

    if (!key) throw new OccurrenceUnavailable()

    return { key, identityVersion }
  }

  async function withMeanings(rows: readonly LibraryRow[]) {
    if (rows.length === 0) return []

    const meanings = await loadMeanings()

    return rows.map((row) => ({
      ...row,
      meaning: meanings[row.occurrence]?.trim() || null,
    }))
  }

  return {
    async libraryPage(limit: number, afterKey: string | null) {
      const { rows, totalLearned } = await storage.libraryPage(limit, afterKey)
      const page = rows.slice(0, limit)

      return {
        items: await withMeanings(page),
        totalLearned,
        nextKey:
          rows.length > limit ? (page.at(-1)?.identityKey ?? null) : null,
      }
    },
    async status(occurrences: readonly string[], includePractice = false) {
      const { entries } = await loadIndex()
      const candidates = [
        ...new Set(
          occurrences.flatMap((occurrence) => {
            const key = entries[occurrence]

            return key ? [key] : []
          }),
        ),
      ]
      const [knownKeys, misses] = await Promise.all([
        storage.knownKeys(candidates),
        includePractice ? storage.getPracticeWords().catch(() => null) : [],
      ])
      const known = new Set(knownKeys)
      const exact = new Map(misses?.map((item) => [item.word, item]))
      // Review state is due-first. Keep the earliest reminder for each identity.
      const related = new Map(
        misses?.toReversed().map((item) => [entries[item.word], item]),
      )

      return occurrences.map((occurrence) => {
        const key = entries[occurrence]

        if (!key) return { occurrence, status: 'unresolved' }

        const status = known.has(key) ? 'known' : 'unknown'

        if (!misses) return { occurrence, status, practice: 'unavailable' }

        const practice = exact.get(occurrence) ?? related.get(key)

        return { occurrence, status, practice }
      })
    },
    async learn(occurrence: string) {
      const { key, identityVersion } = await resolve(occurrence)
      const meanings = await loadMeanings()

      if (!meanings[occurrence]?.trim()) throw new OccurrenceUnavailable()

      return storage.learn(key, identityVersion, occurrence)
    },
    async remove(occurrence: string) {
      const { key } = await resolve(occurrence)

      return { removalId: await storage.remove(key) }
    },
    async undo(occurrence: string, removalId: string) {
      const { key } = await resolve(occurrence)
      const restored = await storage.undo(key, removalId)

      if (!restored) throw new RemovalChanged()

      return restored
    },
  }
}
