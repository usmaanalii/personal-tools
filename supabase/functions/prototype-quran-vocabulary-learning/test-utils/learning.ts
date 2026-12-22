import { HttpResponse, http } from 'msw'
import { vocabularyIdentityVersion } from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
import { server } from '../../tests/server.ts'
import { createVocabularyLearningEndpoint } from '../endpoint.ts'

export const supabaseUrl = 'https://vocabulary.example'
export const ownerId = '18300000-0000-4000-8000-000000000001'
export const occurrence = '2:2:2'
export const identity = 'كِتَٰب'
export const authorization = 'Bearer user-session'

export function buildResourceRequest(
  suffix = '',
  {
    method = 'GET',
    body,
    token = authorization,
    origin,
  }: {
    readonly method?: string
    readonly body?: string
    readonly token?: string
    readonly origin?: string
  } = {},
) {
  return new Request(
    `${supabaseUrl}/functions/v1/prototype-quran-vocabulary-learning/v1/me/learned-words${suffix}`,
    {
      method,
      headers: {
        ...(token && { authorization: token }),
        ...(origin && { origin }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body,
    },
  )
}

export function createTestLearningEndpoint({
  meanings = { [occurrence]: 'the Book' },
  entries = { [occurrence]: identity },
}: {
  readonly meanings?: Readonly<Record<string, string>>
  readonly entries?: Readonly<Record<string, string>>
} = {}) {
  return createVocabularyLearningEndpoint({
    supabaseUrl,
    publicKey: 'test-public-key',
    serviceRoleKey: 'test-service-key',
    allowedOrigins: ['https://reader.example'],
    loadIndex: async () => ({
      identityVersion: vocabularyIdentityVersion,
      entries,
    }),
    loadMeanings: async () => meanings,
  })
}

export function mockSignedInOwner() {
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, ({ request }) =>
      request.headers.get('authorization') === authorization
        ? HttpResponse.json({ id: ownerId, is_anonymous: false })
        : new HttpResponse(null, { status: 401 }),
    ),
  )
}
