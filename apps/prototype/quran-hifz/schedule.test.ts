import { expect, it } from 'vitest'
import { buildSchedule } from './schedule'

it('keeps six daily recitations between memorisation and 1–1 across the spring clock change and month end', () => {
  const schedule = buildSchedule('2026-03-27')

  expect(schedule.slice(0, 8)).toMatchObject([
    { date: '2026-03-27', activity: 'Memorisation' },
    { date: '2026-03-28', activity: 'Recite' },
    { date: '2026-03-29', activity: 'Recite' },
    { date: '2026-03-30', activity: 'Recite' },
    { date: '2026-03-31', activity: 'Recite' },
    { date: '2026-04-01', activity: 'Recite' },
    { date: '2026-04-02', activity: 'Recite' },
    { date: '2026-04-03', stage: '1–1', activity: 'Rest' },
  ])
})

it('matches every Al-Isra stage boundary and reading date, including consecutive seven-day 1–5 and 1–6 stages', () => {
  const intervals = buildSchedule('2026-01-01').slice(7)

  const stages = Object.entries(
    Object.groupBy(intervals, (day) => day.stage),
  ).map(([stage, days]) => [
    stage,
    days?.at(0)?.date,
    days?.at(-1)?.date,
    days?.filter((day) => day.activity === 'Recite').map((day) => day.date),
  ])

  expect(stages).toEqual([
    [
      '1–1',
      '2026-01-08',
      '2026-01-14',
      ['2026-01-09', '2026-01-11', '2026-01-13'],
    ],
    ['1–2', '2026-01-15', '2026-01-21', ['2026-01-16', '2026-01-19']],
    ['1–3', '2026-01-22', '2026-01-28', ['2026-01-23', '2026-01-27']],
    ['1–4', '2026-01-29', '2026-02-04', ['2026-02-01']],
    ['1–5', '2026-02-05', '2026-02-11', ['2026-02-07']],
    ['1–6', '2026-02-12', '2026-02-18', ['2026-02-14']],
    ['1–7', '2026-02-19', '2026-02-26', ['2026-02-22']],
    ['1–8', '2026-02-27', '2026-03-07', ['2026-03-03']],
    ['1–9', '2026-03-08', '2026-03-17', ['2026-03-13']],
  ])
  expect(intervals.filter((day) => day.activity === 'Rest')).toHaveLength(56)
})
