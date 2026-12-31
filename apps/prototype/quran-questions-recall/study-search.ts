import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import {
  formatPassage,
  getConfirmedPassages,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import { normalizeStudySearch } from '@prototype/src/features/study/study-search-text'

export { normalizeStudySearch }

const referencePattern = /^[1-9]\d*:[1-9]\d*$/u

export function matchesReference(
  passages: readonly StudyPassage[],
  query: string,
) {
  if (!referencePattern.test(query)) return false

  const [surah, aayah] = query.split(':').map(Number)

  return (
    aayah !== undefined &&
    passages.some(
      (passage) =>
        passage.surah === surah &&
        passage.start <= aayah &&
        aayah <= passage.end,
    )
  )
}

export function rankQuestion(question: StudyQuestion, query: string) {
  const passages = getConfirmedPassages(question)

  if (matchesReference(passages, query)) return 3

  const visualText =
    question.capture_details?.blocks?.flatMap((block) => {
      if (block.kind === 'image') return [block.label, block.description]

      if (block.kind === 'table')
        return [block.label, ...block.columns, ...block.rows.flat()]

      return []
    }) ?? []
  const fields = [
    question.display_title,
    question.question,
    question.answer,
    question.personal_note,
    question.image_description,
    ...visualText,
    ...passages.map(formatPassage),
  ].map((field) => normalizeStudySearch(field ?? ''))
  if (fields.includes(query)) return 2

  return fields.some((field) =>
    referencePattern.test(query)
      ? field.match(/\d+:\d+/gu)?.includes(query)
      : field.includes(query),
  )
    ? 1
    : 0
}

export function findRelatedQuestions(
  draft: Pick<
    StudyQuestion,
    'id' | 'question' | 'answer' | 'passages' | 'surah' | 'aayah'
  >,
  questions: readonly StudyQuestion[],
) {
  const title = normalizeStudySearch(draft.question)
  const passages = getConfirmedPassages(draft)

  return questions.flatMap((question) => {
    if (question.id === draft.id) return []

    const existingTitle = question.display_title ?? question.question
    const normalizedTitle = normalizeStudySearch(existingTitle)
    const shared = getConfirmedPassages(question).flatMap((existing) =>
      passages.flatMap((passage) => {
        const start = Math.max(existing.start, passage.start)
        const end = Math.min(existing.end, passage.end)

        return existing.surah === passage.surah && start <= end
          ? [formatPassage({ surah: passage.surah, start, end })]
          : []
      }),
    )
    if (shared.length)
      return [
        {
          id: question.id,
          title: existingTitle,
          match: `Matching passage · ${shared[0]}`,
        },
      ]
    if (title && normalizedTitle && title.includes(normalizedTitle))
      return [
        {
          id: question.id,
          title: existingTitle,
          match: `Matching phrase · ${existingTitle}`,
        },
      ]

    if (title && normalizedTitle.includes(title))
      return [
        {
          id: question.id,
          title: existingTitle,
          match: `Matching phrase · ${draft.question}`,
        },
      ]

    return []
  })
}
