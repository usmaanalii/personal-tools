import { formatPassage } from '../src/features/study/study-passages'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { getAayahReference } from '../src/features/study/study-mushaf-location'
import { parseReference } from '@prototype/src/features/quran/aayah-reference'
import {
  containsWord,
  type BookPage,
  type AayahRange,
  type Entry,
  type PracticeAttempt,
} from './enrolment'
import { groupBy } from './practice'

export function getAttemptRange(attempt: PracticeAttempt) {
  return { first_aayah: attempt.from_aayah, last_aayah: attempt.to_aayah }
}

export function getPageAttempts(record: BookPage) {
  return [
    ...(record.standalone ?? []),
    ...record.completions.flatMap((read) => read.repeats ?? []),
  ]
}

export function groupAttempts(attempts: readonly PracticeAttempt[]) {
  return groupBy(attempts, (attempt) =>
    getAssignedPassage(getAttemptRange(attempt)),
  )
}
import type { CurrentMark } from './practice'

export function getAssignedPassage({ first_aayah, last_aayah }: AayahRange) {
  const [surah, start] = first_aayah
  const [lastSurah, end] = last_aayah

  if (surah !== lastSurah) return `${surah}:${start}–${lastSurah}:${end}`

  return formatPassage({ surah, start, end })
}

async function loadPageWords(
  source: ReturnType<typeof createEditionSource>,
  page: number,
  signal: AbortSignal,
) {
  const lines = await source.loadLines(page, signal)
  const rows = lines.flatMap((line) =>
    line.type === 'ayah'
      ? [line.tokens.flatMap(({ ref }) => (ref ? [ref] : []))]
      : [],
  )

  return [1, 2, 3, 4].flatMap((number) => {
    const quarter = { page, number }
    const refs = rows
      .filter(
        (_, index) =>
          Math.floor(((index + 0.5) * 4) / rows.length) + 1 === number,
      )
      .flat()

    return refs.map((ref) => ({ ref, quarter, aayah: getAayahReference(ref) }))
  })
}

type Layout = Awaited<ReturnType<typeof loadPageWords>>

export async function loadPracticePassages(
  entry: Entry,
  marks: readonly CurrentMark[],
  signal: AbortSignal,
) {
  const source = createEditionSource(entry.edition)
  const main = await loadPageWords(source, entry.page, signal)
  const markedAayahs = marks.map((mark) => getAayahReference(mark.ref))

  async function extend(words: Layout, direction: number): Promise<Layout> {
    const edge = direction < 0 ? words.at(0) : words.at(-1)
    const limit = direction < 0 ? entry.first_aayah : entry.last_aayah

    if (!edge || edge.aayah === limit.join(':')) return []

    const needed = markedAayahs.some(
      (aayah) =>
        direction * aayah.localeCompare(edge.aayah, 'en', { numeric: true }) >=
        0,
    )

    if (!needed) return []

    const adjacent = await loadPageWords(
      source,
      edge.quarter.page + direction,
      signal,
    )
    const rest = await extend(adjacent, direction)

    return direction < 0 ? [...rest, ...adjacent] : [...adjacent, ...rest]
  }

  const [before, after] = await Promise.all([extend(main, -1), extend(main, 1)])
  const assigned = [...before, ...main, ...after].filter(({ ref }) =>
    containsWord(entry, ref),
  )
  const refs = new Set(marks.map((mark) => mark.ref))
  const marked = assigned.filter(({ ref }) => refs.has(ref))

  if (marked.length !== refs.size) throw new Error('Unmatched practice marks')

  return getPassages(entry, assigned, marked)
}

function getPassages(entry: Entry, assigned: Layout, marked: Layout) {
  const aayahs = [...new Set(assigned.map((word) => word.aayah))]
  const affected = [...new Set(marked.map((word) => word.quarter))]
  const full =
    affected.filter((quarter) => quarter.page === entry.page).length === 4
  const regions = affected.map((quarter) => {
    const indices = assigned
      .filter((word) => word.quarter === quarter)
      .map((word) => aayahs.indexOf(word.aayah))
    const mistakes = marked
      .filter((word) => word.quarter === quarter)
      .map((word) => aayahs.indexOf(word.aayah))

    return {
      quarter,
      start: Math.min(...indices, Math.min(...mistakes) - 1),
      end: Math.max(...indices, Math.max(...mistakes) + 1),
    }
  })

  const starts = regions.flatMap((region, index) => {
    const previous = regions[index - 1]

    if (!previous) return [index]
    if (full) return []

    const adjacent =
      previous.quarter.page === region.quarter.page &&
      previous.quarter.number + 1 === region.quarter.number

    return previous.end < region.start && !adjacent ? [index] : []
  })

  return starts.map((offset, index) => {
    const group = regions.slice(offset, starts[index + 1])
    const start = Math.min(...group.map((region) => region.start))
    const end = Math.max(...group.map((region) => region.end))
    const quarters = group.map((region) => region.quarter)
    const events = marked.filter((word) => quarters.includes(word.quarter))
    const refs = [...new Set(events.map((word) => word.aayah))]
    const label = getQuarterLabel(entry.page, quarters, full)
    const from = parseReference(aayahs[Math.max(0, start)] ?? '')
    const to = parseReference(aayahs[Math.min(aayahs.length - 1, end)] ?? '')

    if (!from || !to) throw new Error('Invalid practice range')

    return {
      range: full ? entry : { first_aayah: from, last_aayah: to },
      reason: `${label} · Marks on ${refs.join(', ')}`,
      missingPrevious: start < 0,
      missingNext: end >= aayahs.length,
    }
  })
}

function getQuarterLabel(
  page: number,
  regions: readonly Layout[number]['quarter'][],
  full: boolean,
) {
  const other = regions.filter((q) => q.page !== page)
  const describe = (q: Layout[number]['quarter']) =>
    `page ${q.page} quarter ${q.number}`

  if (full)
    return `Full assignment (${['quarters 1–4', ...other.map(describe)].join(', ')})`
  if (other.length)
    return regions.map(describe).join(', ').replace(/^page/, 'Page')

  const quarters = regions.map((q) => q.number)
  const first = Math.min(...quarters)
  const last = Math.max(...quarters)

  if (quarters.length === 1) return `Quarter ${first}`
  if (last === first + 1) return `Half page (quarters ${first}–${last})`
  if (last - first + 1 === quarters.length) return `Quarters ${first}–${last}`

  return `Quarters ${quarters.join(' and ')}`
}
