import { buildReadingExample, comparison } from './saved-comparison'
import { buildQuestion } from './study-recall-testing'
import { questions } from './quran-questions-recall-testing'
import araf from '../../public/qul-1405h/p171.json'
import baqarah from '../../public/qul-1405h/p9.json'
import { http, HttpResponse } from 'msw'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import { server } from '../../src/test-server'

export function servePage() {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p9.json'), () =>
      HttpResponse.json({ ...baqarah, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p9.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p171.json'), () =>
      HttpResponse.json({ ...araf, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p171.woff2'), buildFontResponse),
  )
}

export function serveComparison(details = comparison.entry.details) {
  servePage()
  const question = buildQuestion(buildReadingExample(details))

  server.use(http.get(questions, () => HttpResponse.json([question])))

  return question
}
