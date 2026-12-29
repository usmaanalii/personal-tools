import { HttpResponse, http } from 'msw'
import type {
  VocabularyLibraryEntry,
  VocabularyLibrarySearchPage,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { server } from '../../src/test-server'
import { learnedWordsUrl } from './vocabulary-learning'

export function buildEntry(
  overrides: Partial<VocabularyLibraryEntry> = {},
): VocabularyLibraryEntry {
  return {
    identityKey: 'كِتَاب',
    occurrence: '2:2:2',
    learnedAt: '2026-12-20T14:30:00Z',
    meaning: 'the Book',
    ...overrides,
  }
}

export function mockLibrary(
  getResponse: (params: URLSearchParams) => Response | Promise<Response>,
  removal?: {
    readonly occurrence: string
    readonly remove: () => Response | Promise<Response>
    readonly undo?: (removalId: string) => Response
  },
) {
  server.use(
    http.get(learnedWordsUrl, ({ request }) =>
      request.headers.get('authorization') === 'Bearer user-session'
        ? getResponse(new URL(request.url).searchParams)
        : new HttpResponse(null, { status: 401 }),
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals`,
      async ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer user-session' &&
        removal &&
        params['occurrence'] === removal.occurrence &&
        (await request.text()) === ''
          ? removal.remove()
          : new HttpResponse(null, { status: 400 }),
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals/:removalId/undo`,
      async ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer user-session' &&
        removal?.undo &&
        params['occurrence'] === removal.occurrence &&
        typeof params['removalId'] === 'string' &&
        (await request.text()) === ''
          ? removal.undo(params['removalId'])
          : new HttpResponse(null, { status: 400 }),
    ),
  )
}

export function libraryResponse(
  items: readonly VocabularyLibrarySearchPage['items'][number][],
  {
    all = items,
    nextCursor = null,
  }: {
    readonly all?: readonly VocabularyLibraryEntry[]
    readonly nextCursor?: string | null
  } = {},
) {
  return HttpResponse.json({
    items,
    totalLearned: all.length,
    nextCursor,
    chapters: [
      ...new Set(all.map(({ occurrence }) => Number(occurrence.split(':')[0]))),
    ].sort((a, b) => a - b),
    hasUnavailableAnnotations: false,
  })
}
