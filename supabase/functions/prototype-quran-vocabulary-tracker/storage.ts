import { z } from 'zod'
import {
  VocabularyArabicKeySchema,
  VocabularyLibraryGroupSchema,
  type VocabularyLibraryQuery,
  VocabularyOccurrenceSchema,
  vocabularyLibraryPageLimit,
} from '../../../packages/api-contracts/src/quran-vocabulary.ts'
import type { LibrarySearchBoundary } from './library-cursor.ts'

type StorageConfig = {
  readonly supabaseUrl: string
  readonly publicKey: string
  readonly serviceRoleKey: string
}

const reviewState = z.object({
  items: z.array(
    z.object({ word: VocabularyOccurrenceSchema, difficult: z.boolean() }),
  ),
})
const learnedRow = z.object({
  occurrence: VocabularyOccurrenceSchema,
  learned_at: z.iso.datetime({ offset: true }),
})
const libraryRows = z.array(
  learnedRow.extend({ identity_key: VocabularyArabicKeySchema }),
)
const libraryPage = z.object({
  rows: libraryRows.max(vocabularyLibraryPageLimit + 1),
  total_learned: z.number().int().nonnegative(),
})
const librarySearchPage = libraryPage
  .extend({
    rows: libraryRows.element
      .extend({
        meaning: z.string().min(1).nullable(),
        group: VocabularyLibraryGroupSchema.optional(),
      })
      .array()
      .max(vocabularyLibraryPageLimit + 1),
    chapters: z.array(z.number().int().min(1).max(114)).max(114),
    has_unavailable_annotations: z.boolean(),
    revision: z.string().min(1),
  })
  .or(z.object({ stale: z.literal(true) }))
// PostgREST can serialize a null composite as a row with all fields null.
const undoRow = learnedRow
  .or(z.object({ occurrence: z.null(), learned_at: z.null() }))
  .nullable()

function toLearnedWord({ occurrence, learned_at }: z.infer<typeof learnedRow>) {
  return { occurrence, learnedAt: learned_at }
}

export function createLearningStorage(
  { supabaseUrl, publicKey, serviceRoleKey }: StorageConfig,
  {
    authorization,
    ownerId,
    signal,
  }: {
    readonly authorization: string
    readonly ownerId: string
    readonly signal: AbortSignal
  },
) {
  const reader = { headers: { apikey: publicKey, authorization }, signal }
  const writer = {
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
    },
    // After dispatch, cancellation cannot establish whether the write committed.
    signal: null,
  }

  const credentials = {
    library_search: reader,
    library_page: reader,
    known_keys: reader,
    review_state: reader,
    learn_word: writer,
    remove_word: writer,
    undo_remove_word: writer,
  }

  async function rpc(
    operation: keyof typeof credentials,
    args: Readonly<Record<string, unknown>>,
  ): Promise<unknown> {
    const access = credentials[operation]

    signal.throwIfAborted()

    const response = await fetch(
      new URL(
        `/rest/v1/rpc/prototype_quran_vocabulary__${operation}`,
        supabaseUrl,
      ),
      {
        method: 'POST',
        headers: {
          ...access.headers,
          'content-type': 'application/json',
        },
        redirect: 'error',
        signal: access.signal,
        body: JSON.stringify(args),
      },
    )

    if (!response.ok) throw new Error('Learning storage unavailable')

    return response.json()
  }

  return {
    async searchLibrary(
      search: VocabularyLibraryQuery & Partial<LibrarySearchBoundary>,
    ) {
      const page = librarySearchPage.parse(
        await rpc('library_search', { search }),
      )

      if ('stale' in page) return page

      return {
        rows: page.rows.map(({ identity_key, meaning, group, ...row }) => ({
          ...toLearnedWord(row),
          identityKey: identity_key,
          meaning,
          group,
        })),
        totalLearned: page.total_learned,
        hasUnavailableAnnotations: page.has_unavailable_annotations,
        chapters: page.chapters,
        revision: page.revision,
      }
    },
    async libraryPage(limit: number, afterKey: string | null) {
      const page = libraryPage.parse(
        await rpc('library_page', { page_limit: limit, after_key: afterKey }),
      )

      return {
        rows: page.rows.map(({ identity_key, ...row }) => ({
          ...toLearnedWord(row),
          identityKey: identity_key,
        })),
        totalLearned: page.total_learned,
      }
    },
    async getPracticeWords() {
      const { items } = reviewState.parse(await rpc('review_state', {}))

      return items.filter(({ difficult }) => difficult)
    },
    async knownKeys(candidates: readonly string[]) {
      return z
        .array(VocabularyArabicKeySchema)
        .parse(await rpc('known_keys', { candidates }))
    },
    async learn(key: string, version: number, occurrence: string) {
      const row = learnedRow.parse(
        await rpc('learn_word', {
          owner_id: ownerId,
          word_key: key,
          word_version: version,
          word_occurrence: occurrence,
        }),
      )

      return toLearnedWord(row)
    },
    async remove(key: string) {
      return z
        .uuid()
        .nullable()
        .parse(
          await rpc('remove_word', {
            owner_id: ownerId,
            word_key: key,
          }),
        )
    },
    async undo(key: string, removalId: string) {
      const row = undoRow.parse(
        await rpc('undo_remove_word', {
          owner_id: ownerId,
          word_key: key,
          expected_removal_id: removalId,
        }),
      )

      return row && row.occurrence !== null ? toLearnedWord(row) : null
    },
  }
}
