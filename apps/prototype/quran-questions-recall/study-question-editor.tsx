import { Button, IconButton, Input } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import {
  answerLimit,
  citationLength,
  type StudyQuestion,
  questionLimit,
  questionSchema,
  type QuestionUpdate,
  topicLength,
  topicLimit,
} from '@prototype/src/features/study/study-question-client'
import { citationUrlSchema } from '@prototype/src/features/study/study-source-url'

const citationFields = ['Book', 'Author', 'Locator']

function parseTopics(value: string) {
  const topics = value
    .split(/[,،]/u)
    .map((topic) => topic.trim())
    .filter(Boolean)

  return questionSchema.shape.topics.unwrap().safeParse([...new Set(topics)])
}

function focusField(form: HTMLFormElement, name: string) {
  const field = form.elements.namedItem(name)

  if (field instanceof HTMLInputElement) field.focus()
}

function getMissingFields(form: HTMLFormElement) {
  const fields = new FormData(form)
  const missing = citationFields.filter(
    (label) => !String(fields.get(label.toLowerCase()) ?? '').trim(),
  )

  return missing.length === citationFields.length ? [] : missing
}

export function StudyQuestionEditor({
  question: latest,
  onStartEdit,
  onUpdate,
}: {
  readonly question: StudyQuestion
  readonly onStartEdit: () => void
  readonly onUpdate: (changes: QuestionUpdate) => Promise<void>
}) {
  const [question, setQuestion] = useState<StudyQuestion>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [topicError, setTopicError] = useState(false)
  const [missing, setMissing] = useState<readonly string[]>([])
  const [urlError, setUrlError] = useState(false)
  const title = useRef<HTMLInputElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (question) title.current?.focus()
  }, [question])

  function closeEditor() {
    setQuestion(undefined)
    setFailed(false)
    setTopicError(false)
    setMissing([])
    setUrlError(false)

    requestAnimationFrame(() => {
      if (document.activeElement === document.body) editButton.current?.focus()
    })
  }

  const conflict = question?.answer_revision !== latest.answer_revision
  const retry = failed && !conflict

  useEffect(() => {
    if (retry && !busy && document.activeElement === document.body)
      saveButton.current?.focus()
  }, [retry, busy])

  async function saveChanges(form: HTMLFormElement) {
    if (!question || busy || conflict) return

    const fields = new FormData(form)
    const displayTitle = String(fields.get('title') ?? '').trim() || null
    const answer = String(fields.get('answer') ?? '').trim() || null
    const personalNote = String(fields.get('note') ?? '').trim() || null
    const quotation = String(fields.get('quotation') ?? '').trim()
    const memoryCue = String(fields.get('memory-cue') ?? '').trim()
    const book = String(fields.get('book') ?? '').trim()
    const author = String(fields.get('author') ?? '').trim()
    const locator = String(fields.get('locator') ?? '').trim()
    const url = String(fields.get('source-url') ?? '').trim()
    const addingCitation = Boolean(book || author || locator)

    const missingFields = getMissingFields(form)
    setMissing(missingFields)

    if (missingFields[0]) {
      focusField(form, missingFields[0].toLowerCase())
      return
    }

    const parsedUrl = url ? citationUrlSchema.safeParse(url) : undefined

    if (parsedUrl && !parsedUrl.success) {
      setUrlError(true)
      focusField(form, 'source-url')
      return
    }

    const checkedSources = question.answer_support?.checked_comparison_sources
    const resetChecks =
      answer !== question.answer ||
      quotation !== (question.answer_support?.quotation ?? '')
    const supportChanged =
      (resetChecks && checkedSources?.length) ||
      addingCitation ||
      Boolean(url) ||
      quotation !== (question.answer_support?.quotation ?? '') ||
      memoryCue !== (question.answer_support?.memory_cue ?? '')

    const parsedTopics = parseTopics(String(fields.get('topics') ?? ''))

    if (!parsedTopics.success) {
      setTopicError(true)
      focusField(form, 'topics')
      return
    }

    const topics = parsedTopics.data
    const changes: QuestionUpdate = {
      ...(displayTitle !== (question.display_title ?? null) && {
        display_title: displayTitle,
      }),
      ...(answer !== question.answer && { answer }),
      ...(supportChanged && {
        answer_support: {
          ...(!resetChecks &&
            checkedSources && { checked_comparison_sources: checkedSources }),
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

  if (!question) {
    return (
      <IconButton
        icon="edit"
        label="Edit question"
        ref={editButton}
        onClick={() => {
          onStartEdit()
          setQuestion(latest)
        }}
      />
    )
  }

  const saveLabel = retry ? 'Retry changes' : 'Save changes'

  return (
    <form
      aria-label="Edit question"
      className="mt-3 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()

        void saveChanges(event.currentTarget)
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

        {citationFields.map((label) => (
          <label
            key={label}
            htmlFor={`study-source-${label.toLowerCase()}`}
            className="grid gap-1"
          >
            {label}

            <Input
              id={`study-source-${label.toLowerCase()}`}
              name={label.toLowerCase()}
              aria-invalid={missing.includes(label)}
              aria-describedby={
                missing.includes(label) ? 'study-citation-error' : undefined
              }
              onChange={({ currentTarget }) => {
                if (missing.length && currentTarget.form)
                  setMissing(getMissingFields(currentTarget.form))
              }}
              dir="auto"
              maxLength={citationLength}
            />
          </label>
        ))}

        {missing.length > 0 && (
          <p id="study-citation-error" role="alert">
            Enter a book, author and locator.
          </p>
        )}
      </fieldset>

      <div className="grid gap-1">
        <label htmlFor="study-source-url">Source URL</label>

        <Input
          id="study-source-url"
          name="source-url"
          type="url"
          maxLength={2048}
          aria-invalid={urlError}
          onChange={({ currentTarget }) => {
            if (!urlError) return

            const value = currentTarget.value.trim()

            if (!value || citationUrlSchema.safeParse(value).success)
              setUrlError(false)
          }}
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
          onChange={({ currentTarget }) => {
            if (topicError)
              setTopicError(!parseTopics(currentTarget.value).success)
          }}
          aria-describedby={
            topicError
              ? 'study-topic-help study-topic-error'
              : 'study-topic-help'
          }
          disabled={busy}
        />

        <small id="study-topic-help">
          Separate topics with commas. Up to {topicLimit} topics, {topicLength}{' '}
          characters each.
        </small>

        {topicError && (
          <p id="study-topic-error" role="alert">
            Use fewer or shorter topics.
          </p>
        )}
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

      {conflict && (
        <p role="alert">
          This answer changed. Copy your edits, then cancel and reopen the
          editor to see the latest answer.
        </p>
      )}

      {retry && <p role="alert">Could not save changes. Try again.</p>}

      <div className="flex flex-wrap gap-2">
        <Button
          ref={saveButton}
          icon={retry ? 'retry' : undefined}
          size="compact"
          type="submit"
          disabled={busy || conflict}
        >
          {busy ? 'Saving…' : saveLabel}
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
