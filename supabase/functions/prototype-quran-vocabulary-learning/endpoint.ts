import { z } from 'zod'
import {
  VocabularyArabicKeySchema,
  VocabularyBatchRequestSchema,
  VocabularyOccurrenceSchema,
  type VocabularyLibraryEntry,
} from '../../../packages/api-contracts/src/quran-vocabulary.ts'
import type { loadVocabularyIndex } from '../prototype-vocabulary-identities/batch.ts'
import { readVocabularyJson } from '../_shared/quran-vocabulary-request.ts'

type Configuration = {
  readonly supabaseUrl: string
  readonly publicKey: string
  readonly serviceRoleKey: string
  readonly allowedOrigins: readonly string[]
  readonly loadIndex: () => ReturnType<typeof loadVocabularyIndex>
  readonly loadMeanings: () => Promise<Readonly<Record<string, string>>>
}

export const vocabularyLearningMethod = 'POST'
export const vocabularyLearningRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('library') }),
  VocabularyBatchRequestSchema.extend({ action: z.literal('page') }),
  z.strictObject({
    action: z.literal('learn'),
    occurrence: VocabularyOccurrenceSchema,
  }),
  z.strictObject({
    action: z.literal('remove'),
    occurrence: VocabularyOccurrenceSchema,
  }),
  z.strictObject({
    action: z.literal('undo'),
    occurrence: VocabularyOccurrenceSchema,
    removalId: z.uuid(),
  }),
])
const user = z.object({ id: z.uuid(), is_anonymous: z.literal(false) })
const learnedWord = z.object({
  occurrence: VocabularyOccurrenceSchema,
  learned_at: z.iso.datetime({ offset: true }),
})
const libraryRows = z.array(
  learnedWord.extend({ identity_key: VocabularyArabicKeySchema }),
)
// PostgREST serializes a null composite as a row whose fields are all null.
const undoResult = learnedWord
  .or(z.object({ occurrence: z.null(), learned_at: z.null() }))
  .nullable()

function json(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  })
}

export function createVocabularyLearningEndpoint({
  supabaseUrl,
  publicKey,
  serviceRoleKey,
  allowedOrigins,
  loadIndex,
  loadMeanings,
}: Configuration) {
  async function rpc(
    operation: string,
    args: Readonly<Record<string, string | number | readonly string[]>>,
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

  async function getLibrary(
    authorization: string,
    ownerId: string,
  ): Promise<readonly VocabularyLibraryEntry[]> {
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

      if (!last) break

      savedWords = [...savedWords, ...rows]
      url.searchParams.set('identity_key', `gt.${last.identity_key}`)
    }

    if (savedWords.length === 0) return []

    const meanings = await loadMeanings()

    return savedWords.map(({ identity_key, occurrence, learned_at }) => ({
      identityKey: identity_key,
      occurrence,
      learnedAt: learned_at,
      meaning: meanings[occurrence]?.trim() || null,
    }))
  }

  async function handleLearningPost(request: Request) {
    const authorization = request.headers.get('authorization')

    if (!authorization?.startsWith('Bearer ')) {
      return json({ error: 'sign_in_required' }, 401)
    }

    try {
      const verification = await fetch(new URL('/auth/v1/user', supabaseUrl), {
        headers: { apikey: publicKey, authorization },
        redirect: 'error',
      })

      if (verification.status >= 500) throw new Error('Auth unavailable')

      const account = verification.ok
        ? user.safeParse(await verification.json()).data
        : undefined

      if (!account) return json({ error: 'sign_in_required' }, 401)

      const input = vocabularyLearningRequestSchema.safeParse(
        await readVocabularyJson(request),
      )

      if (!input.success) return json({ error: 'invalid_request' }, 400)

      if (input.data.action === 'library') {
        return json(
          { results: await getLibrary(authorization, account.id) },
          200,
        )
      }

      const index = await loadIndex()

      if (input.data.action === 'page') {
        const occurrences = input.data.occurrences.map((occurrence) => ({
          occurrence,
          key: index.entries[occurrence],
        }))
        const candidates = [
          ...new Set(occurrences.flatMap(({ key }) => (key ? [key] : []))),
        ]
        const knownIdentityKeys = new Set(
          z
            .array(VocabularyArabicKeySchema)
            .parse(await rpc('known_keys', { candidates }, authorization)),
        )
        const results = occurrences.map(({ occurrence, key }) => {
          if (!key) return { occurrence, status: 'unresolved' }

          const status = knownIdentityKeys.has(key) ? 'known' : 'unknown'

          return { occurrence, status }
        })

        return json({ results }, 200)
      }

      const { action, occurrence } = input.data
      const key = index.entries[occurrence]

      if (!key) return json({ error: 'word_unavailable' }, 422)

      const ownerAndIdentityArgs = { owner_id: account.id, word_key: key }

      if (action === 'remove') {
        const receipt = z
          .uuid()
          .nullable()
          .parse(await rpc('remove_word', ownerAndIdentityArgs))

        return json({ removalId: receipt }, 200)
      }

      if (action === 'undo') {
        const restored = undoResult.parse(
          await rpc('undo_remove_word', {
            ...ownerAndIdentityArgs,
            expected_removal_id: input.data.removalId,
          }),
        )

        if (!restored || restored.occurrence === null) {
          return json({ error: 'removal_changed' }, 409)
        }

        return json(
          { occurrence: restored.occurrence, learnedAt: restored.learned_at },
          200,
        )
      }

      const meanings = await loadMeanings()

      if (!meanings[occurrence]?.trim())
        return json({ error: 'word_unavailable' }, 422)

      const record = learnedWord.parse(
        await rpc('learn_word', {
          ...ownerAndIdentityArgs,
          word_version: index.identityVersion,
          word_occurrence: occurrence,
        }),
      )

      return json(
        { occurrence: record.occurrence, learnedAt: record.learned_at },
        200,
      )
    } catch {
      return json({ error: 'temporarily_unavailable' }, 503)
    }
  }

  async function respondToLearningMethod(request: Request) {
    switch (request.method) {
      case 'OPTIONS':
        return new Response(null, { status: 204 })
      case vocabularyLearningMethod:
        return handleLearningPost(request)
      default:
        return json({ error: 'method_not_allowed' }, 405)
    }
  }

  return async (request: Request) => {
    const origin = request.headers.get('origin')

    if (origin && !allowedOrigins.includes(origin)) {
      return json({ error: 'origin_not_allowed' }, 403)
    }

    const response = await respondToLearningMethod(request)

    response.headers.set('vary', 'Origin')

    if (origin) {
      response.headers.set('access-control-allow-origin', origin)
      response.headers.set(
        'access-control-allow-methods',
        `${vocabularyLearningMethod}, OPTIONS`,
      )
      response.headers.set(
        'access-control-allow-headers',
        'authorization, apikey, content-type',
      )
    }

    return response
  }
}
