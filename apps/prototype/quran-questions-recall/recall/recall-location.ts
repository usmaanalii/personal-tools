import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { getStudyPassageWord } from '@prototype/src/features/study/study-mushaf-location'
import { formatPassage } from '@prototype/src/features/study/study-passages'
import type { RecallMode } from './session-storage'

export function getRecallLocation(question: StudyQuestion, mode: RecallMode) {
  if (
    question.capture_details?.comparison ||
    question.capture_details?.explanation
  )
    return undefined

  const { page, edition, surah, aayah, word, passages } = question
  const needsWord = mode === 'missing-word'
  const reference =
    surah !== null && aayah !== null ? `${surah}:${aayah}` : undefined

  if (page !== null && (!needsWord || word)) {
    return {
      page,
      edition,
      word,
      reference,
    }
  }

  const passage = passages?.find(
    ({ location }) => location && (!needsWord || location.occurrence),
  )
  if (!passage?.location) return undefined

  return {
    page: passage.location.page,
    edition: passage.location.edition,
    word: getStudyPassageWord(passage),
    reference: formatPassage(passage),
  }
}
