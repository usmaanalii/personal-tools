import { expect, it, vi } from 'vitest'
import { completionGroup, revisionDay } from './revision-day'

it('uses the sunrise on the following local date through the displayed minute boundary', () => {
  vi.stubEnv('TZ', 'Europe/London')
  try {
    const area = { latitude: 51.5, longitude: -0.1, zone: 'Europe/London' }
    const monday = revisionDay(new Date('2026-12-21T23:59:00'), area)
    expect(monday.deadline).toEqual({
      at: Date.parse('2026-12-22T08:04:00Z'),
      solar: true,
    })
    expect(revisionDay(new Date(monday.deadline.at - 1), area).today).toBe(
      '2026-12-21',
    )
    expect(revisionDay(new Date(monday.deadline.at), area).today).toBe(
      '2026-12-22',
    )
  } finally {
    vi.unstubAllEnvs()
  }
})

it('keeps the fallback at six local time across daylight saving and a change of time zone', () => {
  vi.stubEnv('TZ', 'America/New_York')
  try {
    const old = { latitude: 51.5, longitude: -0.1, zone: 'Europe/London' }
    const day = revisionDay(new Date('2026-03-08T09:59:59Z'), old)
    expect(day.today).toBe('2026-03-07')
    expect(day.deadline).toEqual({
      at: Date.parse('2026-03-08T10:00:00Z'),
      solar: false,
    })
    expect(revisionDay(new Date(day.deadline.at)).today).toBe('2026-03-08')
  } finally {
    vi.unstubAllEnvs()
  }
})

it('uses the same fallback during polar night', () => {
  const area = {
    latitude: 89,
    longitude: 0,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
  const day = revisionDay(new Date('2026-12-22T01:00:00'), area)
  expect(day.deadline).toEqual({
    at: Date.parse('2026-12-22T06:00:00'),
    solar: false,
  })
})

it('opens the local day at midnight on a rest day and only once before sunrise', () => {
  const day = revisionDay(new Date('2026-12-22T00:00:00'), undefined, [])
  expect(day.today).toBe('2026-12-22')
  expect(day.deadline.at).toBe(Date.parse('2026-12-23T06:00:00'))
})

it('keeps an untimed overnight save in yesterday after the cutoff and leaves a later catch-up in today', () => {
  const day = revisionDay(new Date('2026-12-22T08:00:00'))
  const read = {
    scheduled_date: '2026-12-21',
    completed_date: '2026-12-22',
    mistakes: null,
    recorded_at: new Date('2026-12-22T01:00:00').toISOString(),
  }
  expect(completionGroup(read, day)).toBe('yesterday')
  const late = {
    ...read,
    recorded_at: new Date('2026-12-22T06:00:00').toISOString(),
  }
  expect(completionGroup(late, day)).toBe('today')
  expect(completionGroup({ ...late, recited_at: read.recorded_at }, day)).toBe(
    'yesterday',
  )
})
