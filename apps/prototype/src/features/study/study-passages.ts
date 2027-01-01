import { z } from 'zod'
import { getChapters } from '../quran/quran-api'
import { pageCount } from '../mushaf/mushaf-pages'
import { normalizeReferenceDigits } from './study-search-text'

import { editionSchema as studyEditionSchema } from '../mushaf/mushaf-source'

export { studyEditionSchema }

const studyLocationSchema = z.object({
  edition: studyEditionSchema,
  page: z.number().int().min(1).max(pageCount),
  occurrence: z.number().int().positive().optional(),
})

export const passageSchema = z
  .object({
    surah: z.number().int().min(1).max(114),
    start: z.number().int().min(1).max(286),
    end: z.number().int().min(1).max(286),
    location: studyLocationSchema.optional(),
  })
  .refine(({ start, end }) => start <= end)
  .refine(({ start, end, location }) => !location?.occurrence || start === end)

export type StudyPassage = z.infer<typeof passageSchema>
export type CapturedStudyPassage = StudyPassage & {
  readonly location: z.infer<typeof studyLocationSchema>
}

export function describeStudyLocation({
  page,
  occurrence,
}: Pick<z.infer<typeof studyLocationSchema>, 'page' | 'occurrence'>) {
  const context = `Page ${page}`
  return occurrence ? `${context} · Word ${occurrence}` : context
}

export function studyPassageKey(passage: StudyPassage) {
  const reference = formatPassage(passage)
  const { location } = passage
  return location
    ? `${reference}:${location.edition}:${location.page}:${location.occurrence ?? ''}`
    : reference
}

export function getConfirmedPassages(question: {
  readonly surah: number | null
  readonly aayah: number | null
  readonly passages?: readonly StudyPassage[] | undefined
}) {
  const { surah, aayah, passages = [] } = question
  const confirmed =
    surah === null || aayah === null
      ? passages
      : [{ surah, start: aayah, end: aayah }, ...passages]
  return [
    ...new Map(
      confirmed.map((passage) => [formatPassage(passage), passage]),
    ).values(),
  ]
}

export function formatPassage({ surah, start, end }: StudyPassage) {
  return start === end ? `${surah}:${start}` : `${surah}:${start}–${end}`
}

export function parseStudyPassage(text: string) {
  const match = /^\s*(\d+):(\d+)(?:\s*[-–]\s*(\d+))?\s*$/u.exec(
    normalizeReferenceDigits(text),
  )

  return passageSchema.safeParse({
    surah: Number(match?.[1]),
    start: Number(match?.[2]),
    end: Number(match?.[3] ?? match?.[2]),
  }).data
}

export async function confirmPassages(
  text: string,
  signal: AbortSignal,
  catalogue?: ReturnType<typeof getChapters>,
) {
  if (!text.trim()) return []

  const passages = text.split(/[,،\n]/u).map(parseStudyPassage)
  const confirmed = passages.filter((passage) => passage !== undefined)
  const invalid = 'Enter valid aayahs or ranges, such as 20:112 or 20:118–119.'
  if (confirmed.length !== passages.length) throw new RangeError(invalid)

  const chapters = await (catalogue ?? getChapters(signal))
  if (confirmed.some(({ surah }) => !chapters.some(({ id }) => id === surah)))
    throw new RangeError(invalid, { cause: 'missing-chapter' })

  if (
    confirmed.some(
      ({ surah, end }) =>
        !chapters.some(({ id, verses }) => id === surah && end <= verses),
    )
  )
    throw new RangeError(invalid)

  return [
    ...new Map(
      confirmed.map((passage) => [formatPassage(passage), passage]),
    ).values(),
  ]
}
