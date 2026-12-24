import { z } from 'zod'
import { getChapters } from '../src/features/quran/quran-api'

export const passageSchema = z
  .object({
    surah: z.number().int().min(1).max(114),
    start: z.number().int().min(1).max(286),
    end: z.number().int().min(1).max(286),
  })
  .refine(({ start, end }) => start <= end)

export type StudyPassage = z.infer<typeof passageSchema>

export function getConfirmedPassages(question: {
  readonly surah: number | null
  readonly aayah: number | null
  readonly passages?: readonly StudyPassage[] | undefined
}) {
  const { surah, aayah, passages = [] } = question
  if (surah === null || aayah === null) return passages

  const primary = { surah, start: aayah, end: aayah }

  return [
    primary,
    ...passages.filter(
      (passage) => formatPassage(passage) !== formatPassage(primary),
    ),
  ]
}

export function formatPassage({ surah, start, end }: StudyPassage) {
  return start === end ? `${surah}:${start}` : `${surah}:${start}–${end}`
}

export function normalizeReferenceDigits(text: string) {
  return text.replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.charCodeAt(0) & 15))
}

export async function confirmPassages(text: string, signal: AbortSignal) {
  if (!text.trim()) return []

  const passages = normalizeReferenceDigits(text)
    .split(/[,،\n]/u)
    .map((value) => {
      const match = /^\s*(\d+):(\d+)(?:\s*[-–]\s*(\d+))?\s*$/u.exec(value)

      return passageSchema.safeParse({
        surah: Number(match?.[1]),
        start: Number(match?.[2]),
        end: Number(match?.[3] ?? match?.[2]),
      }).data
    })
  const confirmed = passages.filter((passage) => passage !== undefined)
  const invalid = 'Enter valid aayahs or ranges, such as 20:112 or 20:118–119.'
  if (confirmed.length !== passages.length) throw new Error(invalid)

  const chapters = await getChapters(signal)
  if (
    confirmed.some(
      ({ surah, end }) =>
        !chapters.some(({ id, verses }) => id === surah && end <= verses),
    )
  )
    throw new Error(invalid)

  return [
    ...new Map(
      confirmed.map((passage) => [formatPassage(passage), passage]),
    ).values(),
  ]
}
