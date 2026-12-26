import pageStarts from './qul-page-starts.json'
import v1Starts from './qul-1405h-page-starts.json'
import { defaultQulEdition, type QulEdition } from './mushaf-source'

function getOccurrenceOrder(occurrence: string) {
  return occurrence
    .split(':')
    .reduce((order, part) => order * 1000 + Number(part), 0)
}

const starts = {
  'qul-1421h': pageStarts.map(getOccurrenceOrder),
  'qul-1405h': v1Starts.map(getOccurrenceOrder),
}

export function getQulPassagePage(
  occurrence: string,
  edition: QulEdition = defaultQulEdition,
) {
  const pageStartOrders = starts[edition]
  const order = getOccurrenceOrder(occurrence)
  let lower = 0
  let upper = pageStartOrders.length

  while (lower < upper) {
    const middle = Math.floor((lower + upper) / 2)

    if ((pageStartOrders[middle] ?? Infinity) <= order) lower = middle + 1
    else upper = middle
  }

  return Math.max(1, lower)
}
