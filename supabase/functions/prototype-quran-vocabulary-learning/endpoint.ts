import { z } from 'zod'
import { buildProblemResponse } from '../../../packages/api-contracts/src/error.ts'
import {
  VocabularyBatchRequestSchema,
  VocabularyLearnedWordSchema,
  VocabularyLibraryPageSchema,
  VocabularyLibraryQuerySchema,
  VocabularyLibrarySearchPageSchema,
  VocabularyOccurrenceSchema,
  VocabularyRemovalIdSchema,
  VocabularyRemovalReceiptSchema,
  VocabularyStatusResponseSchema,
} from '../../../packages/api-contracts/src/quran-vocabulary.ts'
import { readVocabularyJson } from '../_shared/quran-vocabulary-request.ts'
import {
  createLearningOperations,
  OccurrenceUnavailable,
  RemovalChanged,
} from './learning.ts'
import {
  createLibrarySearchCursor,
  decodeLibraryCursor,
  encodeLibraryCursor,
} from './library-cursor.ts'
import { matchLearningResource, vocabularyLearningMethod } from './routes.ts'
import { createLearningStorage } from './storage.ts'

type Configuration = Parameters<typeof createLearningStorage>[0] &
  Parameters<typeof createLearningOperations>[0] & {
    readonly allowedOrigins: readonly string[]
  }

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
const privateHeaders = { 'cache-control': 'no-store' }

function json(body: unknown, status: number) {
  return Response.json(body, { status, headers: privateHeaders })
}

function decodePathSegment(segment: string) {
  try {
    return decodeURIComponent(segment)
  } catch {
    return undefined
  }
}

async function hasEmptyBody(request: Request) {
  const reader = request.body?.getReader()

  if (!reader) return true

  try {
    while (true) {
      const { done, value } = await reader.read()

      if (done) return true

      if (value.byteLength > 0) {
        void reader.cancel().catch(() => {})

        return false
      }
    }
  } catch {
    return false
  } finally {
    reader.releaseLock()
  }
}

const problemStatuses = {
  INVALID_REQUEST: { status: 400, title: 'Invalid request' },
  INVALID_CURSOR: { status: 400, title: 'Invalid cursor' },
  AUTHENTICATION_REQUIRED: { status: 401, title: 'Authentication required' },
  ORIGIN_NOT_ALLOWED: { status: 403, title: 'Origin not allowed' },
  ROUTE_NOT_FOUND: { status: 404, title: 'Route not found' },
  METHOD_NOT_ALLOWED: { status: 405, title: 'Method not allowed' },
  REMOVAL_CHANGED: { status: 409, title: 'Conflict' },
  OCCURRENCE_UNAVAILABLE: { status: 422, title: 'Occurrence unavailable' },
  LEARNING_UNAVAILABLE: { status: 503, title: 'Service unavailable' },
}

function problem(code: keyof typeof problemStatuses, detail: string) {
  const { status, title } = problemStatuses[code]

  return buildProblemResponse({ status, code, title, detail }, privateHeaders)
}

export function createVocabularyLearningEndpoint(config: Configuration) {
  const { supabaseUrl, publicKey, allowedOrigins } = config
  const storage = createLearningStorage(config)
  const learning = createLearningOperations(config, storage)

  async function authenticate(authorization: string) {
    const response = await fetch(new URL('/auth/v1/user', supabaseUrl), {
      headers: { apikey: publicKey, authorization },
      redirect: 'error',
    })

    if (response.status >= 500) throw new Error('Auth unavailable')

    return response.ok ? user.safeParse(await response.json()).data : undefined
  }

  async function handleLegacy(
    request: Request,
    authorization: string,
    ownerId: string,
  ) {
    const input = vocabularyLearningRequestSchema.safeParse(
      await readVocabularyJson(request),
    )

    if (!input.success) return json({ error: 'invalid_request' }, 400)

    switch (input.data.action) {
      case 'library':
        return json(
          { results: await learning.library(authorization, ownerId) },
          200,
        )
      case 'page':
        return json(
          {
            results: await learning.status(
              authorization,
              input.data.occurrences,
            ),
          },
          200,
        )
      case 'learn':
        return json(await learning.learn(ownerId, input.data.occurrence), 200)
      case 'remove':
        return json(await learning.remove(ownerId, input.data.occurrence), 200)
      case 'undo':
        return json(
          await learning.undo(
            ownerId,
            input.data.occurrence,
            input.data.removalId,
          ),
          200,
        )
    }
  }

  async function handleStatus(request: Request, authorization: string) {
    const input = VocabularyBatchRequestSchema.safeParse(
      await readVocabularyJson(request),
    )

    if (!input.success || new URL(request.url).search) {
      return problem('INVALID_REQUEST', 'Send a valid occurrence batch.')
    }

    const items = await learning.status(authorization, input.data.occurrences)

    return json(VocabularyStatusResponseSchema.parse({ items }), 200)
  }

  async function handleLibrary(
    request: Request,
    authorization: string,
    ownerId: string,
  ) {
    const params = new URL(request.url).searchParams
    const query = Object.fromEntries(params)
    const { limit, chapter } = query
    const input = VocabularyLibraryQuerySchema.safeParse({
      ...query,
      limit:
        limit !== undefined && /^[1-9]\d{0,2}$/.test(limit)
          ? Number(limit)
          : limit,
      chapter:
        chapter !== undefined && /^[1-9]\d{0,2}$/.test(chapter)
          ? Number(chapter)
          : chapter,
    })

    if (!input.success || params.size !== Object.keys(query).length) {
      return problem('INVALID_REQUEST', 'Use a valid library query.')
    }

    const { cursor, limit: pageLimit, ...filters } = input.data

    if (Object.values(filters).some((value) => value !== undefined)) {
      const search = {
        ...filters,
        sort: filters.sort ?? 'recent',
        limit: pageLimit,
      }
      const codec = createLibrarySearchCursor(
        config.serviceRoleKey,
        JSON.stringify([ownerId, search]),
      )
      const boundary = cursor ? await codec.decode(cursor) : undefined

      if (cursor && !boundary)
        return problem(
          'INVALID_CURSOR',
          'Use a continuation from this library query.',
        )

      const page = await storage.searchLibrary(authorization, {
        ...search,
        ...boundary,
      })

      if ('stale' in page)
        return problem(
          'INVALID_CURSOR',
          'The library changed. Start again from the first page.',
        )

      const {
        rows,
        total_learned,
        chapters,
        has_unavailable_annotations,
        revision,
      } = page
      const items = rows
        .slice(0, pageLimit)
        .map(({ identity_key, occurrence, learned_at, meaning, group }) => ({
          identityKey: identity_key,
          occurrence,
          learnedAt: learned_at,
          meaning,
          group,
        }))
      const lastItem = items.at(-1)
      const nextCursor =
        rows.length > pageLimit && lastItem
          ? await codec.encode({
              after: lastItem.identityKey,
              afterGroup: lastItem.group?.key,
              revision,
            })
          : null

      return json(
        VocabularyLibrarySearchPageSchema.parse({
          items,
          chapters,
          totalLearned: total_learned,
          hasUnavailableAnnotations: has_unavailable_annotations,
          nextCursor,
        }),
        200,
      )
    }

    const after = cursor
      ? await decodeLibraryCursor(ownerId, pageLimit, cursor)
      : null

    if (after === undefined) {
      return problem(
        'INVALID_REQUEST',
        'Use a continuation from this library and page size.',
      )
    }

    const { nextKey, ...page } = await learning.libraryPage(
      authorization,
      pageLimit,
      after,
    )
    const nextCursor = nextKey
      ? await encodeLibraryCursor(ownerId, pageLimit, nextKey)
      : null

    return json(VocabularyLibraryPageSchema.parse({ ...page, nextCursor }), 200)
  }

  async function handleResource(
    request: Request,
    route: Exclude<
      NonNullable<ReturnType<typeof matchLearningResource>>,
      { operation: 'legacy' }
    >,
    authorization: string,
    ownerId: string,
  ) {
    if (route.operation === 'status')
      return handleStatus(request, authorization)

    if (route.operation === 'library')
      return handleLibrary(request, authorization, ownerId)

    const occurrence = VocabularyOccurrenceSchema.safeParse(
      decodePathSegment(route.occurrence),
    )

    if (
      !occurrence.success ||
      new URL(request.url).search ||
      !(await hasEmptyBody(request))
    ) {
      return problem(
        'INVALID_REQUEST',
        'Use a canonical occurrence and an empty body.',
      )
    }

    if (route.operation === 'remove') {
      return json(
        VocabularyRemovalReceiptSchema.parse(
          await learning.remove(ownerId, occurrence.data),
        ),
        200,
      )
    }

    if (route.operation === 'undo') {
      const removalId = VocabularyRemovalIdSchema.safeParse(
        decodePathSegment(route.removalId),
      )

      if (!removalId.success) {
        return problem('INVALID_REQUEST', 'Use a valid removal receipt.')
      }

      return json(
        VocabularyLearnedWordSchema.parse(
          await learning.undo(ownerId, occurrence.data, removalId.data),
        ),
        200,
      )
    }

    return json(
      VocabularyLearnedWordSchema.parse(
        await learning.learn(ownerId, occurrence.data),
      ),
      200,
    )
  }

  async function respond(
    request: Request,
    route: ReturnType<typeof matchLearningResource>,
  ) {
    if (!route) {
      return problem(
        'ROUTE_NOT_FOUND',
        'Use a documented vocabulary learning route.',
      )
    }

    const legacy = route.operation === 'legacy'

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: privateHeaders })
    }

    if (request.method !== route.method) {
      const response = legacy
        ? json({ error: 'method_not_allowed' }, 405)
        : problem(
            'METHOD_NOT_ALLOWED',
            `Use ${route.method} for this operation.`,
          )
      response.headers.set('allow', `${route.method}, OPTIONS`)

      return response
    }

    const authorization = request.headers.get('authorization')

    try {
      const account = authorization?.startsWith('Bearer ')
        ? await authenticate(authorization)
        : undefined

      if (!authorization || !account) {
        return legacy
          ? json({ error: 'sign_in_required' }, 401)
          : problem(
              'AUTHENTICATION_REQUIRED',
              'Sign in to access learned words.',
            )
      }

      return legacy
        ? await handleLegacy(request, authorization, account.id)
        : await handleResource(request, route, authorization, account.id)
    } catch (error) {
      if (error instanceof OccurrenceUnavailable) {
        return legacy
          ? json({ error: 'word_unavailable' }, 422)
          : problem(
              'OCCURRENCE_UNAVAILABLE',
              'This occurrence is unavailable for the requested operation.',
            )
      }

      if (error instanceof RemovalChanged) {
        return legacy
          ? json({ error: 'removal_changed' }, 409)
          : problem(
              'REMOVAL_CHANGED',
              'A newer change superseded this removal.',
            )
      }

      return legacy
        ? json({ error: 'temporarily_unavailable' }, 503)
        : problem(
            'LEARNING_UNAVAILABLE',
            'Vocabulary learning is temporarily unavailable.',
          )
    }
  }

  return async (request: Request) => {
    const route = matchLearningResource(new URL(request.url).pathname)
    const origin = request.headers.get('origin')

    if (origin && !allowedOrigins.includes(origin)) {
      const response =
        route?.operation === 'legacy'
          ? json({ error: 'origin_not_allowed' }, 403)
          : problem('ORIGIN_NOT_ALLOWED', 'Use an approved browser origin.')
      response.headers.set('vary', 'Origin')

      return response
    }

    const response = await respond(request, route)

    response.headers.set('vary', 'Origin')

    if (origin) {
      response.headers.set('access-control-allow-origin', origin)
      response.headers.set(
        'access-control-allow-methods',
        `${route?.method ?? vocabularyLearningMethod}, OPTIONS`,
      )
      response.headers.set(
        'access-control-allow-headers',
        'authorization, apikey, content-type',
      )
    }

    return response
  }
}
