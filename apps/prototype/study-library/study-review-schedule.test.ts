import { expect, it } from 'vitest'
import { getReviewSchedule, type StudyReview } from './study-review-schedule'

it('advances successful recall from one day to a maximum of thirty days', () => {
  const reviews = [
    '2026-01-05',
    '2026-01-06',
    '2026-01-09',
    '2026-01-16',
    '2026-01-30',
    '2026-03-01',
  ].map((ratedOn, index) => ({
    id: String(index),
    ratedOn,
    rating: 'recalled' as const,
  }))

  const dueDates = reviews.map(
    (_, index) => getReviewSchedule(reviews.slice(0, index + 1))?.dueOn,
  )

  expect(dueDates).toEqual([
    '2026-01-06',
    '2026-01-09',
    '2026-01-16',
    '2026-01-30',
    '2026-03-01',
    '2026-03-31',
  ])
})

it('makes a missed answer due tomorrow and restarts its interval on the next successful recall', () => {
  const reviews: readonly StudyReview[] = [
    { id: '1', ratedOn: '2026-01-05', rating: 'recalled' },
    { id: '2', ratedOn: '2026-01-06', rating: 'recalled' },
    { id: '3', ratedOn: '2026-01-09', rating: 'again' },
    { id: '4', ratedOn: '2026-01-10', rating: 'recalled' },
  ]

  const missed = getReviewSchedule(reviews.slice(0, 3))
  const recalled = getReviewSchedule(reviews)

  expect(missed).toMatchObject({ dueOn: '2026-01-10', rating: 'again' })
  expect(recalled).toMatchObject({ dueOn: '2026-01-11', rating: 'recalled' })
})
