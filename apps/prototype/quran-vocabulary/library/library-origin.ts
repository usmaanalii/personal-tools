import { vocabularyReaderPath } from '../paths'
import { getQulPassagePage } from '../../src/features/mushaf/qul-passage-page'

import type { MushafSource } from '../../src/features/mushaf/mushaf-source'

export function getLibraryOrigin(
  occurrence: string,
  edition?: MushafSource['edition'],
) {
  const page = getQulPassagePage(
    occurrence,
    edition === 'foundation-1441h' ? 'qul-1421h' : edition,
  )
  const verse = occurrence.split(':').slice(0, 2).join(':')
  const params = new URLSearchParams({
    page: String(page),
    view: 'word',
    word: occurrence,
    origin: '1',
  })

  return { href: `${vocabularyReaderPath}?${params}`, page, verse }
}
