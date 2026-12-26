import { vocabularyReaderPath } from '../paths'
import { getQulPassagePage } from '../../src/features/mushaf/qul-passage-page'

import type { QulEdition } from '../../src/features/mushaf/mushaf-source'
import { getReadingPreferences } from '../use-reading-preferences'

export function getLibraryOrigin(
  occurrence: string,
  edition: QulEdition | undefined = getReadingPreferences()?.edition,
) {
  const page = getQulPassagePage(occurrence, edition)
  const verse = occurrence.split(':').slice(0, 2).join(':')
  const params = new URLSearchParams({
    page: String(page),
    view: 'word',
    word: occurrence,
    origin: '1',
  })

  return { href: `${vocabularyReaderPath}?${params}`, page, verse }
}
