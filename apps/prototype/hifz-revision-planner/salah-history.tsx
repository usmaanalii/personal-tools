import { formatBookDate } from './book-date'
import { containsWord, type AayahRange, type BookPage } from './enrolment'
import { scoreMarks } from './practice'
import { getAssignedPassage } from './practice-passages'

type Reading = BookPage['completions'][number]

function countMistakes(page: BookPage, read: Reading, range: AayahRange) {
  if (getAssignedPassage(page) === getAssignedPassage(range))
    return read.mistakes
  if (read.mistakes === 0) return 0
  if (read.mistakes === null || !read.marks?.length) return null

  return scoreMarks(read.marks.filter(({ ref }) => containsWord(range, ref)))
    .mistakes
}

function describeCount(read: Reading, count: number) {
  return `${formatBookDate(read.completed_date)} · ${count} ${count === 1 ? 'mistake' : 'mistakes'}`
}

function compareReadings(
  page: BookPage,
  range: AayahRange,
  before?: Reading,
  after?: Reading,
) {
  if (!after) return { waiting: true, comparison: 'Waiting for next reading' }
  if (!before) return { comparison: 'No comparable count' }

  const first = countMistakes(page, before, range)
  const last = countMistakes(page, after, range)

  if (first === null || last === null)
    return { comparison: 'No comparable count' }

  return {
    comparison: `${describeCount(before, first)} → ${describeCount(after, last)}`,
    change: last - first,
  }
}

function compareReadingTimes(a: Reading, b: Reading) {
  // Date-only reviews predate the introduction of salah logging.
  if (!a.recorded_at && !b.recorded_at)
    return a.completed_date.localeCompare(b.completed_date)
  if (!a.recorded_at) return -1
  if (!b.recorded_at) return 1

  return Date.parse(a.recorded_at) - Date.parse(b.recorded_at)
}

function getFollowUps(page: BookPage) {
  const readings = [...page.completions].sort(compareReadingTimes)
  const entries = readings
    .flatMap((read) => read.salah ?? [])
    .sort((a, b) => a.recited_date.localeCompare(b.recited_date))

  const pairs = entries.map((entry) => {
    const range = { first_aayah: entry.from_aayah, last_aayah: entry.to_aayah }
    const logged = Date.parse(entry.recorded_at)
    const index = readings.findIndex(
      (item) => item.recorded_at && Date.parse(item.recorded_at) >= logged,
    )
    const before = index < 0 ? readings.at(-1) : readings[index - 1]
    const after = readings[index]
    const ambiguous = readings.some(
      (item) =>
        (item.recorded_at && Date.parse(item.recorded_at) === logged) ||
        (before &&
          item !== before &&
          compareReadingTimes(item, before) === 0) ||
        (after && item !== after && compareReadingTimes(item, after) === 0),
    )
    const passage = getAssignedPassage(range)
    const key = [passage, before?.scheduled_date, after?.scheduled_date].join(
      '/',
    )

    return {
      key,
      passage,
      date: formatBookDate(entry.recited_date),
      ...compareReadings(page, range, ambiguous ? undefined : before, after),
    }
  })

  return [...new Map(pairs.map((pair) => [pair.key, pair])).values()]
    .reverse()
    .map((pair) => ({
      ...pair,
      dates: pairs
        .filter(({ key }) => key === pair.key)
        .map(({ date }) => date)
        .join(', '),
    }))
}

export function SalahHistory({ page }: { readonly page: BookPage }) {
  const results = getFollowUps(page)

  if (!results.length) return null

  const changes = results.flatMap(({ change }) =>
    change === undefined ? [] : [change],
  )
  const waiting = results.filter((item) => item.waiting).length
  const unavailable = results.length - changes.length - waiting
  const fewer = changes.filter((change) => change < 0).length
  const unchanged = changes.filter((change) => change === 0).length
  const more = changes.filter((change) => change > 0).length

  return (
    <details className="mb-3">
      <summary className="cursor-pointer py-3 font-book-slab font-bold">
        After salah
      </summary>

      {changes.length > 0 && (
        <div className="grid gap-1 pb-2">
          <strong>
            Fewer mistakes on {fewer} of {changes.length} follow-up
            {changes.length === 1 ? '' : 's'}
          </strong>

          <span>
            {unchanged} unchanged · {more} more
          </span>
        </div>
      )}

      {results.length > 1 && waiting + unavailable > 0 && (
        <p>
          {waiting} waiting · {unavailable} without comparable counts
        </p>
      )}

      {results.map((item) => (
        <div key={item.key} className="grid gap-1 py-2">
          <strong>
            {item.passage} · Recited in salah · {item.dates}
          </strong>

          <span>{item.comparison}</span>
        </div>
      ))}
    </details>
  )
}
