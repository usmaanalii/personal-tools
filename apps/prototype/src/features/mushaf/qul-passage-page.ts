import pageStarts from './qul-page-starts.json'

function getOccurrenceOrder(occurrence: string) {
  return occurrence
    .split(':')
    .reduce((order, part) => order * 1000 + Number(part), 0)
}

const pageStartOrders = pageStarts.map(getOccurrenceOrder)

export function getQulPassagePage(occurrence: string) {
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
