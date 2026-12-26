import { createQulSource } from './mushaf-pages'
import type { MushafSource } from './mushaf-source'
import { createQuranFoundationSource } from './quran-foundation-source'

export function createEditionSource(edition: MushafSource['edition']) {
  if (edition === 'foundation-1441h') return createQuranFoundationSource()

  return createQulSource(undefined, edition)
}
