import { z } from 'zod'

const reviewSchema = z.object({
  id: z.string(),
  ratedOn: z.iso.date(),
  rating: z.enum(['recalled', 'again']),
})

export type StudyReview = Readonly<z.infer<typeof reviewSchema>>

const savedReviewSchema = reviewSchema.extend({
  questionId: z.uuid(),
  ratedAt: z.number().int(),
})
type SavedReview = Readonly<z.infer<typeof savedReviewSchema>>

const intervals = [1, 3, 7, 14, 30]

export type ReviewSchedule = {
  readonly dueOn: string
  readonly rating: StudyReview['rating']
  readonly recalled: number
}

export const reviewDateFormatter = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeZone: 'UTC',
})

function getDueDate(ratedOn: string, interval: number) {
  const date = new Date(ratedOn)
  date.setUTCDate(date.getUTCDate() + interval)

  return date.toISOString().slice(0, 10)
}

export function getNextReviewMidnight(today: string) {
  return new Date(`${getDueDate(today, 1)}T00:00:00`)
}

export function getReviewSchedule(reviews: readonly StudyReview[]) {
  return reviews.reduce<ReviewSchedule | undefined>((previous, review) => {
    const recalled =
      review.rating === 'again'
        ? 0
        : Math.min((previous?.recalled ?? 0) + 1, intervals.length)
    const interval = intervals[Math.max(0, recalled - 1)] ?? 1

    return {
      dueOn: getDueDate(review.ratedOn, interval),
      rating: review.rating,
      recalled,
    }
  }, undefined)
}

export function getLocalReviewDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function reviewPrefix(accountId: string) {
  return `study-review:${accountId}:`
}

export function difficultyKey(accountId: string, questionId: string) {
  return `study-recall-difficult:${accountId}:${questionId}`
}

export function readStudyReviews(accountId: string): readonly SavedReview[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(reviewPrefix(accountId)))
    .flatMap((key) => {
      const raw = localStorage.getItem(key)
      if (raw === null) return []

      return [savedReviewSchema.parse(JSON.parse(raw))]
    })
    .sort(
      (left, right) =>
        left.ratedAt - right.ratedAt || left.id.localeCompare(right.id),
    )
}

export function tryReadStudyReviews(accountId: string) {
  try {
    return readStudyReviews(accountId)
  } catch {
    return undefined
  }
}

export function saveStudyReview(
  accountId: string,
  questionId: string,
  sessionId: string,
  rating: StudyReview['rating'],
  date: Date,
) {
  const key = `${reviewPrefix(accountId)}${questionId}:${sessionId}`
  const stored = localStorage.getItem(key)
  if (stored !== null) return savedReviewSchema.parse(JSON.parse(stored)).rating

  const review: SavedReview = {
    id: sessionId,
    questionId,
    rating,
    ratedAt: date.getTime(),
    ratedOn: getLocalReviewDate(date),
  }
  localStorage.setItem(key, JSON.stringify(review))

  return rating
}
