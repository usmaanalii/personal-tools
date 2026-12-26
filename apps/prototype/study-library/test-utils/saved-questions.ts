import { http, HttpResponse } from 'msw'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import { server } from '@prototype/src/test-server'
import { buildQuestion } from './study-recall-testing'

export function mockUnavailableStudyPage() {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
}

export function buildSavedQuestion(
  overrides: { readonly question?: string; readonly answer?: string } = {},
) {
  return buildQuestion({
    id: '4ba125c7-28c4-4154-86e0-9a5294006557',
    question: 'The original question',
    answer: null,
    answer_revision: '21900000-0000-4000-8000-000000000008',
    ...overrides,
  })
}
