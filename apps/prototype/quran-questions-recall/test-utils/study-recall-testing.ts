import { onTestFinished } from 'vitest'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { renderQuranQuestionsRecallPage } from './quran-questions-recall-testing'

export const recallUrl = `${import.meta.env.BASE_URL}quran-questions-recall/?view=recall`

export function openRecall() {
  onTestFinished(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  return renderQuranQuestionsRecallPage(recallUrl)
}

export function buildQuestion(
  overrides: Partial<StudyQuestion> = {},
): StudyQuestion {
  return {
    id: crypto.randomUUID(),
    question: 'What is the explanation?',
    answer: 'Example explanation.',
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
    ...overrides,
  }
}
