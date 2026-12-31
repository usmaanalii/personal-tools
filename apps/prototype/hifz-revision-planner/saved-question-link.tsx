import {
  studyPath,
  type StudyQuestion,
} from '../src/features/study/study-question-client'
import { backButton, outlineButton } from './recitation-styles'
import type { useSavedPrompts } from './reading-drafts'

export function PromptCheck({
  prompts,
}: {
  readonly prompts: ReturnType<typeof useSavedPrompts>
}) {
  if (prompts.isFetching) return <p role="status">Checking saved questions…</p>
  if (!prompts.isError) return null

  return (
    <div role="alert">
      Couldn’t check saved questions.
      <button
        type="button"
        className={backButton}
        onClick={() => void prompts.refetch()}
      >
        Retry check
      </button>
    </div>
  )
}

export function SavedQuestionLink({
  id,
  word,
}: Pick<StudyQuestion, 'id' | 'word'>) {
  return (
    <a
      href={`${studyPath}?question=${id}`}
      className={`${outlineButton} mt-2 box-border w-full`}
    >
      Try saved question
      <span className="sr-only">{word}</span>
    </a>
  )
}
