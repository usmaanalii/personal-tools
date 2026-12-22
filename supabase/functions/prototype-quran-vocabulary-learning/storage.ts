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

export function createLearningStorage({
  supabaseUrl,
  publicKey,
  serviceRoleKey,
}: StorageConfig) {
  async function rpc(
    operation: string,
    args: Readonly<Record<string, unknown>>,
    userAuthorization?: string,
  ): Promise<unknown> {
    const response = await fetch(
      new URL(
        `/rest/v1/rpc/prototype_quran_vocabulary__${operation}`,
        supabaseUrl,
      ),
      {
        method: 'POST',
        headers: {
          apikey: userAuthorization ? publicKey : serviceRoleKey,
          authorization: userAuthorization ?? `Bearer ${serviceRoleKey}`,
          'content-type': 'application/json',
        },
        redirect: 'error',
        body: JSON.stringify(args),
      },
    )

    if (!response.ok) throw new Error('Learning storage unavailable')

    return response.json()
  }

  async function listRows(authorization: string, ownerId: string) {
    const url = new URL(
      '/rest/v1/prototype_quran_vocabulary__known_words',
      supabaseUrl,
    )
    url.search = new URLSearchParams({
      select: 'identity_key,occurrence,learned_at',
      user_id: `eq.${ownerId}`,
      removal_id: 'is.null',
      order: 'identity_key.asc',
    }).toString()
    let savedWords: z.infer<typeof libraryRows> = []

    while (true) {
      const response = await fetch(url, {
        headers: { apikey: publicKey, authorization },
        redirect: 'error',
      })

      if (!response.ok) throw new Error('Learning storage unavailable')

      const rows = libraryRows.parse(await response.json())
      const last = rows.at(-1)

      if (!last) return savedWords

      savedWords = [...savedWords, ...rows]
      url.searchParams.set('identity_key', `gt.${last.identity_key}`)
    }
  }

  return {
    listRows,
    async searchLibrary(
      authorization: string,
      search: VocabularyLibraryQuery & Partial<LibrarySearchBoundary>,
    ) {
      return librarySearchPage.parse(
        await rpc('library_search', { search }, authorization),
      )
    },
    async libraryPage(
      authorization: string,
      limit: number,
      afterKey: string | null,
    ) {
      return libraryPage.parse(
        await rpc(
          'library_page',
          { page_limit: limit, after_key: afterKey },
          authorization,
        ),
      )
    },
    async knownKeys(authorization: string, candidates: readonly string[]) {
      return z
        .array(VocabularyArabicKeySchema)
        .parse(await rpc('known_keys', { candidates }, authorization))
    },
    async learn(
      ownerId: string,
      key: string,
      version: number,
      occurrence: string,
    ) {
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
    async remove(ownerId: string, key: string) {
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
    async undo(ownerId: string, key: string, removalId: string) {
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
