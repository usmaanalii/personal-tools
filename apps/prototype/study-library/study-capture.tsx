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
      className="study-form"
      onSubmit={(event) => {
        event.preventDefault()

        if (question.trim()) onSave(question.trim())
      }}
    >
      <label className="study-field" htmlFor={questionId}>
        <span>Question</span>
        <input
          className="study-input"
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
