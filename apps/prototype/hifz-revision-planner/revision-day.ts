import { getTimes } from 'suncalc'
import { z } from 'zod'
import type { BookPage, Reading } from './enrolment'
import { buildPageSchedule, getCalendarDate } from './schedule'

export const areaSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  zone: z.string(),
})
export type Area = z.infer<typeof areaSchema>

function boundary(date: string, area?: Area) {
  // Local noon selects the right solar day even across a clock change.
  const noon = new Date(`${date}T12:00:00`)
  if (area && area.zone === Intl.DateTimeFormat().resolvedOptions().timeZone) {
    const { sunrise } = getTimes(noon, area.latitude, area.longitude)
    if (sunrise && sunrise.toLocaleDateString('sv-SE') === date) {
      // The deadline must agree with the displayed minute.
      return { at: Math.round(sunrise.getTime() / 60000) * 60000, solar: true }
    }
  }
  return { at: new Date(`${date}T06:00:00`).getTime(), solar: false }
}

export function revisionDay(
  now: Date,
  area?: Area,
  pages?: readonly BookPage[],
) {
  const local = now.toLocaleDateString('sv-SE')
  const morning = boundary(local, area)
  const previous = getCalendarDate(local, -1)
  // Only outstanding assignments need the grace period. Older overdue work
  // must not hold back today's queue once yesterday is finished.
  const beforeSunrise = now.getTime() < morning.at
  const before =
    beforeSunrise &&
    (!pages ||
      pages.some(
        (page) =>
          !page.completions.some((read) => read.scheduled_date === previous) &&
          buildPageSchedule(page, previous).some(
            (day) => day.date === previous && day.activity === 'Recite',
          ),
      ))
  const today = before ? previous : local
  const yesterday = getCalendarDate(today, -1)
  const start = before ? boundary(today, area) : morning
  const deadline = before ? morning : boundary(getCalendarDate(local, 1), area)
  return {
    today,
    yesterday,
    local,
    beforeSunrise,
    start: start.at,
    previousStart: boundary(yesterday, area).at,
    deadline,
  }
}

export function completionGroup(
  read: Reading,
  day: ReturnType<typeof revisionDay>,
): 'today' | 'yesterday' | undefined {
  const { today, yesterday, local, start, previousStart, deadline } = day
  // Early starts count towards the newly opened queue. A date-only entry
  // can use its same-date save to resolve the cutoff without assigning a time.
  if (!read.recited_at && read.completed_date < yesterday) return
  const saved =
    !read.recited_at && read.recorded_at && new Date(read.recorded_at)
  const instant = read.recited_at
    ? Date.parse(read.recited_at)
    : saved && saved.toLocaleDateString('sv-SE') === read.completed_date
      ? saved.getTime()
      : undefined
  if (instant !== undefined) {
    if (instant >= deadline.at) return
    if (instant >= start || read.scheduled_date === today) return 'today'
    if (instant >= previousStart || read.scheduled_date === yesterday)
      return 'yesterday'
    return
  }
  if (
    day.beforeSunrise &&
    today === local &&
    read.completed_date === local &&
    read.scheduled_date < today
  )
    return 'yesterday'
  if (read.completed_date === today || read.completed_date === local)
    return 'today'
  if (read.completed_date === yesterday) return 'yesterday'
  return undefined
}
