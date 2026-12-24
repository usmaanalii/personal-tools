import type { StudyQuestion } from './study-question-client'
import {
  formatPassage,
  getConfirmedPassages,
  normalizeReferenceDigits,
} from './study-passages'

export function normalizeStudySearch(text: string) {
  return normalizeReferenceDigits(text)
    .normalize('NFD')
    .replace(/[\p{M}ـ]/gu, '')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim()
}

export function rankQuestion(question: StudyQuestion, query: string) {
  const passages = getConfirmedPassages(question)
  const [surah, aayah] = query.split(':').map(Number)
  const reference = /^[1-9]\d*:[1-9]\d*$/u.test(query)
  if (
    reference &&
    aayah !== undefined &&
    passages.some(
      (passage) =>
        passage.surah === surah &&
        passage.start <= aayah &&
        aayah <= passage.end,
    )
  )
    return 3

  const fields = [
    question.display_title,
    question.question,
    question.answer,
    question.personal_note,
    question.image_description,
    ...passages.map(formatPassage),
  ].map((field) => normalizeStudySearch(field ?? ''))
  if (fields.includes(query)) return 2

  return fields.some((field) =>
    reference
      ? field.match(/\d+:\d+/gu)?.includes(query)
      : field.includes(query),
  )
    ? 1
    : 0
}
