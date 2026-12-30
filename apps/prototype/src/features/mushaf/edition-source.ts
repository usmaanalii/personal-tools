import { createQulSource } from './mushaf-pages'
import { defaultQulEdition, type MushafSource } from './mushaf-source'
import { createQuranFoundationSource } from './quran-foundation-source'

export function createEditionSource(edition: MushafSource['edition']) {
  if (edition === 'foundation-1441h') return createQuranFoundationSource()

  const assetBaseUrl =
    edition === defaultQulEdition
      ? import.meta.env.STORYBOOK_QUL_ASSETS
      : undefined

  return createQulSource(assetBaseUrl, edition)
}
