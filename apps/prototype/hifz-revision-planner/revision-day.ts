import { getTimes } from 'suncalc'
import { z } from 'zod'
import { getCalendarDate } from './schedule'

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

export function revisionDay(now: Date, area?: Area) {
  const local = now.toLocaleDateString('sv-SE')
  const morning = boundary(local, area)
  const before = now.getTime() < morning.at
  const today = before ? getCalendarDate(local, -1) : local
  const start = before ? boundary(today, area) : morning
  const deadline = before ? morning : boundary(getCalendarDate(local, 1), area)
  return { today, local, start: start.at, deadline }
}
