import { Button, IconButton, Input } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import {
  answerLimit,
  citationLength,
  type StudyQuestion,
  questionLimit,
  type QuestionUpdate,
  topicLength,
  topicLimit,
} from './study-question-client'
import { citationUrlSchema } from './study-source-url'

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
  const [citationError, setCitationError] = useState(false)
  const [urlError, setUrlError] = useState(false)
  const title = useRef<HTMLInputElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (editing) title.current?.focus()
  }, [editing])

  function closeEditor() {
    setEditing(false)
    setFailed(false)
    setTopicError(false)
    setCitationError(false)
    setUrlError(false)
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
    const quotation = String(fields.get('quotation') ?? '').trim()
    const memoryCue = String(fields.get('memory-cue') ?? '').trim()
    const book = String(fields.get('book') ?? '').trim()
    const author = String(fields.get('author') ?? '').trim()
    const locator = String(fields.get('locator') ?? '').trim()
    const url = String(fields.get('source-url') ?? '').trim()
    const addingCitation = Boolean(book || author || locator)

    if (addingCitation && !(book && author && locator)) {
      setCitationError(true)
      return
    }

    const parsedUrl = url ? citationUrlSchema.safeParse(url) : undefined
    if (parsedUrl && !parsedUrl.success) {
      setUrlError(true)
      return
    }

    const supportChanged =
      addingCitation ||
      Boolean(url) ||
      quotation !== (question.answer_support?.quotation ?? '') ||
      memoryCue !== (question.answer_support?.memory_cue ?? '')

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
      ...(supportChanged && {
        answer_support: {
          quotation,
          memory_cue: memoryCue,
          sources: [
            ...(question.answer_support?.sources ?? []),
            ...(addingCitation
              ? [
                  {
                    id: crypto.randomUUID(),
                    kind: 'book' as const,
                    book,
                    author,
                    locator,
                  },
                ]
              : []),
            ...(parsedUrl?.success
              ? [
                  {
                    id: crypto.randomUUID(),
                    kind: 'web' as const,
                    url: parsedUrl.data,
                  },
                ]
              : []),
          ],
        },
      }),
      ...(JSON.stringify(topics) !== JSON.stringify(question.topics ?? []) && {
        topics,
      }),
      ...(personalNote !== (question.personal_note ?? null) && {
        personal_note: personalNote,
      }),
    }
    setTopicError(false)
    setCitationError(false)
    setUrlError(false)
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
      <IconButton
        icon="edit"
        label="Edit question"
        ref={editButton}
        onClick={() => setEditing(true)}
      />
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
        <label htmlFor="study-edit-quotation">Quotation</label>
        <textarea
          id="study-edit-quotation"
          name="quotation"
          dir="auto"
          rows={2}
          defaultValue={question.answer_support?.quotation ?? ''}
          maxLength={answerLimit}
          disabled={busy}
          className="w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2"
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor="study-edit-memory-cue">Memory cue</label>
        <textarea
          id="study-edit-memory-cue"
          name="memory-cue"
          dir="auto"
          rows={2}
          defaultValue={question.answer_support?.memory_cue ?? ''}
          maxLength={answerLimit}
          disabled={busy}
          className="w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2"
        />
      </div>
      <fieldset className="grid min-w-0 gap-2 border-0 p-0" disabled={busy}>
        <legend className="font-semibold">Add a book citation</legend>
        {['Book', 'Author', 'Locator'].map((label) => (
          <label
            key={label}
            htmlFor={`study-source-${label.toLowerCase()}`}
            className="grid gap-1"
          >
            {label}
            <Input
              id={`study-source-${label.toLowerCase()}`}
              name={label.toLowerCase()}
              dir="auto"
              maxLength={citationLength}
            />
          </label>
        ))}
        {citationError && <p role="alert">Enter a book, author and locator.</p>}
      </fieldset>
      <div className="grid gap-1">
        <label htmlFor="study-source-url">Source URL</label>
        <Input
          id="study-source-url"
          name="source-url"
          type="url"
          maxLength={2048}
          aria-invalid={urlError}
          aria-describedby={urlError ? 'study-source-url-error' : undefined}
          disabled={busy}
        />
        {urlError && (
          <p id="study-source-url-error" role="alert">
            Enter an HTTP or HTTPS link without sign-in credentials.
          </p>
        )}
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
        <Button
          icon={failed ? 'retry' : undefined}
          size="compact"
          type="submit"
          disabled={busy}
        >
          {busy ? 'Saving…' : failed ? 'Retry changes' : 'Save changes'}
        </Button>
        <Button
          icon="close"
          size="compact"
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={closeEditor}
        >
          Cancel edit
        </Button>
      </div>
    </form>
  )
}
