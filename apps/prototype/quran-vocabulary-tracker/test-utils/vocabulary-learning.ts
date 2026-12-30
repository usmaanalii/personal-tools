import { HttpResponse, http } from 'msw'
import { buildProblemResponse } from '@scratch-pages/api-contracts/error'
import { onTestFinished, vi } from 'vitest'
import type { ReaderAuth } from '../../src/app/reader-account'
import {
  buildFontResponse,
  buildQulPageResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import { server } from '../../src/test-server'

const supabaseUrl = 'https://vocabulary.example'
export const vocabularyLearningUrl = `${supabaseUrl}/functions/v1/prototype-quran-vocabulary-tracker`
export const learnedWordsUrl = `${vocabularyLearningUrl}/v1/me/learned-words`
const sessionToken = 'user-session'

export function buildRemovalChangedResponse() {
  return buildProblemResponse(
    {
      status: 409,
      code: 'REMOVAL_CHANGED',
      title: 'Conflict',
      detail: 'A newer change superseded this removal.',
    },
    {},
  )
}

export const readerAuth = {
  observeSession(listener) {
    listener({
      status: 'authenticated',
      identity: { id: 'reader', label: 'Reader' },
    })

    return () => {}
  },
  signIn: async () => {},
  signOut: async () => {},
  getAccountAccessToken: async () => sessionToken,
} satisfies ReaderAuth

export function buildSwitchableReaderAuth() {
  const listeners = new Set<Parameters<ReaderAuth['observeSession']>[0]>()
  const auth = {
    ...readerAuth,
    observeSession(listener) {
      listeners.add(listener)
      listener({
        status: 'authenticated',
        identity: { id: 'first', label: 'First reader' },
      })

      return () => listeners.delete(listener)
    },
    getAccountAccessToken: async (ownerId) => `${ownerId}-session`,
    async signOut() {
      for (const notify of listeners) {
        notify({ status: 'guest' })
      }
    },
  } satisfies ReaderAuth

  return {
    auth,
    switchAccount() {
      for (const notify of listeners) {
        notify({
          status: 'authenticated',
          identity: { id: 'second', label: 'Second reader' },
        })
      }
    },
  }
}

export function mockVocabularyPage({
  learningEnabled = true,
  meanings,
}: {
  readonly learningEnabled?: boolean
  readonly meanings: Readonly<Record<string, string>>
}) {
  vi.stubEnv('VITE_QURAN_VOCABULARY_LEARNING', String(learningEnabled))
  vi.stubEnv('VITE_SUPABASE_URL', supabaseUrl)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-public-key')
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('english-wbw-translation.json', 'qul'), () =>
      HttpResponse.json(meanings),
    ),
  )
}

export function mockChoicePage() {
  mockVocabularyPage({
    meanings: {
      '1:1:1': 'In the name',
      '2:7:4': 'their hearts',
      '2:7:6': 'their hearing',
    },
  })

  server.use(
    http.get(getQulAssetUrl('p3.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p3.json'), () =>
      HttpResponse.json({
        page: 3,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [
              { glyph: '', ref: '2:7:4', text: 'قُلُوبِهِمۡ' },
              { glyph: '', ref: '2:7:6', text: 'سَمۡعِهِمۡۖ' },
            ],
          },
        ],
      }),
    ),
  )
}

export function mockVocabularyLearning({
  occurrence,
  getPageStatus,
  learn,
  remove,
  undo,
}: {
  readonly occurrence: string
  readonly getPageStatus: () =>
    | 'known'
    | 'unknown'
    | 'unresolved'
    | 'unavailable'
  readonly learn?: () => Response
  readonly remove?: () => Response
  readonly undo?: (removalId: string) => Response
}) {
  server.use(
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      if (request.headers.get('authorization') !== `Bearer ${sessionToken}`) {
        return new HttpResponse(null, { status: 401 })
      }

      const body: unknown = await request.json()

      if (
        !body ||
        typeof body !== 'object' ||
        !('occurrences' in body) ||
        !Array.isArray(body.occurrences) ||
        body.occurrences.length !== 1 ||
        body.occurrences[0] !== occurrence
      ) {
        return new HttpResponse(null, { status: 400 })
      }

      const status = getPageStatus()

      if (status === 'unavailable') {
        return new HttpResponse(null, { status: 503 })
      }

      return HttpResponse.json({ items: [{ occurrence, status }] })
    }),
    http.put(`${learnedWordsUrl}/:occurrence`, async ({ request, params }) =>
      request.headers.get('authorization') === `Bearer ${sessionToken}` &&
      params['occurrence'] === occurrence &&
      (await request.text()) === '' &&
      learn
        ? learn()
        : new HttpResponse(null, { status: 400 }),
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals`,
      async ({ request, params }) => {
        if (
          request.headers.get('authorization') !== `Bearer ${sessionToken}` ||
          params['occurrence'] !== occurrence ||
          (await request.text()) !== '' ||
          !remove
        ) {
          return new HttpResponse(null, { status: 400 })
        }

        return remove()
      },
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals/:removalId/undo`,
      async ({ request, params }) => {
        if (
          request.headers.get('authorization') !== `Bearer ${sessionToken}` ||
          params['occurrence'] !== occurrence ||
          typeof params['removalId'] !== 'string' ||
          (await request.text()) !== '' ||
          !undo
        ) {
          return new HttpResponse(null, { status: 400 })
        }

        return undo(params['removalId'])
      },
    ),
  )
}
