import { Button, Input } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import {
  answerLimit,
  type StudyQuestion,
  questionLimit,
  type QuestionUpdate,
  topicLength,
  topicLimit,
} from './study-question-client'

export function StudyQuestionEditor({
  question,
  onUpdate,
}: {
  readonly question: StudyQuestion
  readonly onUpdate: (changes: QuestionUpdate) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [topicError, setTopicError] = useState(false)
  const title = useRef<HTMLInputElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (editing) title.current?.focus()
  }, [editing])

  function closeEditor() {
    setEditing(false)
    setFailed(false)
    setTopicError(false)
    requestAnimationFrame(() => editButton.current?.focus())
  }

  async function saveChanges(form: HTMLFormElement) {
    const fields = new FormData(form)
    const displayTitle = String(fields.get('title') ?? '').trim() || null
    const answer = String(fields.get('answer') ?? '').trim() || null
    const rawTopics = String(fields.get('topics') ?? '')
    const topics = Array.from(
      new Set(
        rawTopics
          .split(/[,،]/u)
          .map((topic) => topic.trim())
          .filter(Boolean),
      ),
    )
    const personalNote = String(fields.get('note') ?? '').trim() || null

    if (
      topics.length > topicLimit ||
      topics.some((topic) => topic.length > topicLength)
    ) {
      setTopicError(true)
      return
    }

    const changes: QuestionUpdate = {
      ...(displayTitle !== (question.display_title ?? null) && {
        display_title: displayTitle,
      }),
      ...(answer !== question.answer && { answer }),
      ...(JSON.stringify(topics) !== JSON.stringify(question.topics ?? []) && {
        topics,
      }),
      ...(personalNote !== (question.personal_note ?? null) && {
        personal_note: personalNote,
      }),
    }
    setTopicError(false)
    setBusy(true)

    try {
      if (Object.keys(changes).length > 0) await onUpdate(changes)
      closeEditor()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <Button
        variant="outline"
        ref={editButton}
        onClick={() => setEditing(true)}
      >
        Edit question
      </Button>
    )
  }

  return (
    <form
      aria-label="Edit question"
      className="mt-3 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void saveChanges(event.currentTarget)
      }}
    >
      <div className="grid gap-1">
        <label htmlFor="study-display-title">Display title</label>
        <Input
          id="study-display-title"
          name="title"
          ref={title}
          dir="auto"
          defaultValue={question.display_title ?? ''}
          maxLength={questionLimit}
          disabled={busy}
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor="study-edit-answer">Answer</label>
        <textarea
          id="study-edit-answer"
          name="answer"
          dir="auto"
          rows={3}
          defaultValue={question.answer ?? ''}
          maxLength={answerLimit}
          disabled={busy}
          className="w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2"
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor="study-edit-topics">Topics</label>
        <Input
          id="study-edit-topics"
          name="topics"
          dir="auto"
          defaultValue={question.topics?.join(', ') ?? ''}
          aria-invalid={topicError}
          aria-describedby="study-topic-help"
          disabled={busy}
        />
        <small id="study-topic-help">
          Separate topics with commas. Up to {topicLimit} topics, {topicLength}{' '}
          characters each.
        </small>
        {topicError && <p role="alert">Use fewer or shorter topics.</p>}
      </div>
      <div className="grid gap-1">
        <label htmlFor="study-edit-note">Personal note</label>
        <textarea
          id="study-edit-note"
          name="note"
          dir="auto"
          rows={3}
          defaultValue={question.personal_note ?? ''}
          maxLength={answerLimit}
          disabled={busy}
          className="w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2"
        />
      </div>
      {failed && <p role="alert">Could not save changes. Try again.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : failed ? 'Retry changes' : 'Save changes'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={closeEditor}
        >
          Cancel edit
        </Button>
      </div>
    </form>
  )
}
