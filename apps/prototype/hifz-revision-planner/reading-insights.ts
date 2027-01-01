import { groupBy } from './practice'
import type { BookPage, Reading, Salah } from './enrolment'

export function localTime(iso: string, timeZone?: string | null) {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timeZone ?? undefined,
  })
}

export function classifyTime(read: Reading) {
  if (read.recited_period) return read.recited_period
  if (!read.recited_at || !read.recited_timezone) return
  const hour = Number(
    localTime(read.recited_at, read.recited_timezone).slice(0, 2),
  )
  if (hour < 5 || hour >= 22) return 'Night'
  if (hour < 12) return 'Morning'
  return hour < 17 ? 'Afternoon' : 'Evening'
}

export function readingTime(read: Reading) {
  return read.recited_at
    ? localTime(read.recited_at, read.recited_timezone)
    : read.recited_period
}

export function daysBetween(first: string, last: string) {
  return (Date.parse(last) - Date.parse(first)) / 86400000
}

// Save order can resolve legacy same-day logs, but never supplies a time-of-day sample.
function instant(read: Reading) {
  return read.recited_at ?? (read.recited_period ? null : read.recorded_at)
}
export function compareReadings(a: Reading, b: Reading) {
  const x = instant(a),
    y = instant(b)
  return (
    a.completed_date.localeCompare(b.completed_date) ||
    (x && y ? Date.parse(x) - Date.parse(y) : 0)
  )
}

export function eventsFor(page: BookPage) {
  return page.completions
    .flatMap((read) => [
      ...(read.salah ?? []).map((event) => ({
        ...event,
        kind: 'In salah',
        attempt_id: undefined,
        scheduled: read.scheduled_date,
      })),
      ...(read.repeats ?? []).map((event) => ({
        ...event,
        kind: 'Repeated',
        scheduled: read.scheduled_date,
      })),
    ])
    .sort(
      (a, b) =>
        a.recited_date.localeCompare(b.recited_date) ||
        Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
    )
}

function follows(event: Salah, read: Reading) {
  const at = instant(read)
  return (
    event.recited_date.localeCompare(read.completed_date) ||
    (at ? Date.parse(event.recorded_at) - Date.parse(at) : 0)
  )
}

export function intervalsFor(page: BookPage) {
  const readings = [...page.completions].sort(
    (a, b) =>
      compareReadings(a, b) || a.scheduled_date.localeCompare(b.scheduled_date),
  )
  const events = eventsFor(page)
  return readings.map((read, index) => {
    const previous = readings[index - 1]
    const next = readings[index + 1]
    const uncertain = Boolean(
      (previous && compareReadings(previous, read) === 0) ||
        (next && compareReadings(read, next) === 0),
    )
    const prior = readings[index - 2]
    const ambiguous =
      uncertain ||
      Boolean(previous && prior && compareReadings(prior, previous) === 0) ||
      events.some(
        (event) =>
          follows(event, read) === 0 ||
          (previous && follows(event, previous) === 0),
      )
    const practice = events.filter(
      (event) =>
        previous && follows(event, previous) > 0 && follows(event, read) < 0,
    )
    return {
      read,
      previous,
      practice,
      ambiguous,
      gap: previous
        ? daysBetween(previous.completed_date, read.completed_date)
        : undefined,
    }
  })
}

export function samplesFor(pages: readonly BookPage[], since: string) {
  return pages.flatMap((page) =>
    intervalsFor(page).flatMap(({ read, gap, practice, ambiguous }) => {
      const period = classifyTime(read)
      if (
        !read.full_page ||
        !period ||
        read.completed_date < since ||
        read.mistakes === null
      )
        return []
      const key = `${page.edition}/${page.page}`
      const kinds = [...new Set(practice.map((item) => item.kind))].sort()
      return [
        {
          key,
          page: page.page,
          period,
          mistakes: read.mistakes,
          match:
            ambiguous || gap === undefined
              ? null
              : [key, gap, ...kinds].join('/'),
        },
      ]
    }),
  )
}

export function average(values: readonly number[]) {
  return values.reduce((sum, x) => sum + x, 0) / values.length
}

export function comparablePages(
  samples: ReturnType<typeof samplesFor>,
  first: string,
  second: string,
) {
  const matches = groupBy(samples, (s) => s.match)
  const pairs = [...matches].flatMap(([key, rows]) => {
    const row = rows[0]
    const counts = (period: string) =>
      rows.filter((item) => item.period === period).map((item) => item.mistakes)
    const left = counts(first),
      right = counts(second)
    if (!key || !row || !left.length || !right.length) return []
    return [
      {
        key: row.key,
        page: row.page,
        left: average(left),
        right: average(right),
      },
    ]
  })
  // Equal weight per matched condition within a page, then per page.
  return [...groupBy(pairs, (p) => p.key)]
    .map(([key, rows]) => ({
      key,
      page: rows[0]?.page,
      left: average(rows.map((r) => r.left)),
      right: average(rows.map((r) => r.right)),
    }))
    .sort((a, b) => Number(a.page) - Number(b.page))
}
