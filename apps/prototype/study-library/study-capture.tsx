import { studyControlClassName } from './study-styles'
import { StudyButton } from './study-button'
import { useId, useState } from 'react'

export function StudyCapture({
  onSave,
}: {
  readonly onSave: (question: string) => void
}) {
  const questionId = useId()
  const [question, setQuestion] = useState('')

  return (
    <form
      className="grid w-[min(100%,32rem)] gap-2 [&_button]:justify-self-start"
      onSubmit={(event) => {
        event.preventDefault()

        if (question.trim()) onSave(question.trim())
      }}
    >
      <label
        className="grid w-[min(100%,32rem)] gap-2 [&_span]:font-[650]"
        htmlFor={questionId}
      >
        <span>Question</span>
        <input
          className={`${studyControlClassName} w-full`}
          id={questionId}
          dir="auto"
          required
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
      </label>
      <StudyButton type="submit" disabled={!question.trim()}>
        Save question
      </StudyButton>
    </form>
  )
}
