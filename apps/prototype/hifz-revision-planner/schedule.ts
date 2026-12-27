export function getToday() {
  return new Date().toLocaleDateString('sv-SE')
}

export function getCalendarDate(startDate: string, offset: number) {
  const start = new Date(startDate)
  const date = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate() + offset,
  )

  return new Date(date).toISOString().slice(0, 10)
}

const intervals = [
  'NYNYNYN',
  'NYNNYNN',
  'NYNNNYN',
  'NNNYNNN',
  'NNYNNNN',
  'NNYNNNN',
  'NNNYNNNN',
  'NNNNYNNNN',
  'NNNNNYNNNN',
]

export const stages = intervals.map((sequence, index) => ({
  name: `1–${index + 1}`,
  sequence,
}))

const plan = [
  ...Array.from({ length: 7 }, (_, index) => ({
    activity: index === 0 ? 'Memorisation' : 'Recite',
    stage: '',
    begins: false,
  })),
  ...stages.flatMap(({ name, sequence }) =>
    Array.from(sequence, (mark, day) => ({
      activity: mark === 'Y' ? 'Recite' : 'Rest',
      stage: name,
      begins: day === 0,
    })),
  ),
]

const finalReading = plan.map((day) => day.activity).lastIndexOf('Recite')

export function getFinalReadingDate(startDate: string) {
  return getCalendarDate(startDate, finalReading)
}

export function getPlannedDay(startDate: string, date: string) {
  const offset = (Date.parse(date) - Date.parse(startDate)) / 86_400_000

  return plan[offset]
}

export function buildSchedule(startDate: string) {
  return plan.map((day, index) => ({
    ...day,
    date: getCalendarDate(startDate, index),
  }))
}
