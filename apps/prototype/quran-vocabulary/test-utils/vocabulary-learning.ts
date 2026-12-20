import { HttpResponse, http } from 'msw'
import { onTestFinished, vi } from 'vitest'
import type { ReaderAuth } from '../../src/app/reader-account'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import { server } from '../../src/test-server'

const supabaseUrl = 'https://vocabulary.example'
export const vocabularyLearningUrl = `${supabaseUrl}/functions/v1/prototype-quran-vocabulary-learning`
const sessionToken = 'user-session'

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
  getVocabularyAccessToken: async () => sessionToken,
} satisfies ReaderAuth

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
    http.get(getQulAssetUrl('english-wbw-translation.json'), () =>
      HttpResponse.json(meanings),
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
  readonly getPageStatus: () => 'known' | 'unknown' | 'unavailable'
  readonly learn?: () => Response
  readonly remove?: () => Response
  readonly undo?: (removalId: string) => Response
}) {
  server.use(
    http.post(vocabularyLearningUrl, async ({ request }) => {
      if (request.headers.get('authorization') !== `Bearer ${sessionToken}`) {
        return new HttpResponse(null, { status: 401 })
      }

      const body: unknown = await request.json()

      if (!body || typeof body !== 'object' || !('action' in body)) {
        return new HttpResponse(null, { status: 400 })
      }

      if (
        body.action === 'page' &&
        'occurrences' in body &&
        Array.isArray(body.occurrences) &&
        body.occurrences.length === 1 &&
        body.occurrences[0] === occurrence
      ) {
        const status = getPageStatus()

        if (status === 'unavailable') {
          return HttpResponse.json(
            { error: 'temporarily_unavailable' },
            { status: 503 },
          )
        }

        return HttpResponse.json({ results: [{ occurrence, status }] })
      }

      if (!('occurrence' in body) || body.occurrence !== occurrence) {
        return new HttpResponse(null, { status: 400 })
      }

      if (body.action === 'learn' && learn) return learn()
      if (body.action === 'remove' && remove) return remove()

      if (
        body.action === 'undo' &&
        undo &&
        'removalId' in body &&
        typeof body.removalId === 'string'
      ) {
        return undo(body.removalId)
      }

      return new HttpResponse(null, { status: 400 })
    }),
  )
}
