import { vocabularyReaderPath } from '../paths'
import { getQulPassagePage } from '../../src/features/mushaf/qul-passage-page'

export function getLibraryOrigin(occurrence: string) {
  const page = getQulPassagePage(occurrence)
  const verse = occurrence.split(':').slice(0, 2).join(':')
  const params = new URLSearchParams({
    page: String(page),
    view: 'word',
    word: occurrence,
    origin: '1',
  })

  return { href: `${vocabularyReaderPath}?${params}`, page, verse }
}
