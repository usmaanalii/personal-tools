import { vocabularyReaderPath } from '../paths'
import pageStarts from './qul-page-starts.json'

function getOccurrenceOrder(occurrence: string) {
  return occurrence
    .split(':')
    .reduce((order, part) => order * 1000 + Number(part), 0)
}

const pageStartOrders = pageStarts.map(getOccurrenceOrder)

export function getLibraryOrigin(occurrence: string) {
  const order = getOccurrenceOrder(occurrence)
  let lower = 0
  let upper = pageStartOrders.length

  while (lower < upper) {
    const middle = Math.floor((lower + upper) / 2)

    if ((pageStartOrders[middle] ?? Infinity) <= order) lower = middle + 1
    else upper = middle
  }

  const page = Math.max(1, lower)
  const verse = occurrence.split(':').slice(0, 2).join(':')
  const params = new URLSearchParams({
    page: String(page),
    view: 'word',
    word: occurrence,
    origin: '1',
  })

  return { href: `${vocabularyReaderPath}?${params}`, page, verse }
}
