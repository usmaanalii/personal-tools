import { Input } from '@scratch-pages/ui'
import { useState } from 'react'
import {
  answerLimit,
  citationLength,
  questionSchema,
  topicLength,
  topicLimit,
  type StudyQuestion,
  type QuestionUpdate,
} from '@prototype/src/features/study/study-question-client'
import { citationUrlSchema } from '@prototype/src/features/study/study-source-url'
import {
  EditorSection,
  focusEditorField,
  getEditorText,
} from './editor-section'

const citationFields = ['Book', 'Author', 'Locator']

function parseTopics(value: string, original: StudyQuestion['topics']) {
  if (original && value === original.join(', '))
    return questionSchema.shape.topics.unwrap().safeParse(original)

  const topics = value
    .split(/[,،]/u)
    .map((topic) => topic.trim())
    .filter(Boolean)

  return questionSchema.shape.topics.unwrap().safeParse([...new Set(topics)])
}

function getMissingFields(fields: FormData) {
  const missing = citationFields.filter(
    (label) => !String(fields.get(label.toLowerCase()) ?? '').trim(),
  )

  return missing.length === citationFields.length ? [] : missing
}

export function useQuestionDetails(busy: boolean, question?: StudyQuestion) {
  const [topicError, setTopicError] = useState(false)
  const [missing, setMissing] = useState<readonly string[]>([])
  const [urlError, setUrlError] = useState(false)
  const support = question?.answer_support
  const sources = support?.sources ?? []
  const [hasLink, setHasLink] = useState(false)
  const [hasBook, setHasBook] = useState(false)
  const count = sources.length + Number(hasLink) + Number(hasBook)

  function readDetails(
    form: HTMLFormElement,
    fields: FormData,
    answer: StudyQuestion['answer'],
  ): QuestionUpdate | undefined {
    const personalNote =
      getEditorText(fields, 'note', question?.personal_note) || null
    const quotation = getEditorText(fields, 'quotation', support?.quotation)
    const memoryCue = getEditorText(fields, 'memory-cue', support?.memory_cue)
    const book = String(fields.get('book') ?? '').trim()
    const author = String(fields.get('author') ?? '').trim()
    const locator = String(fields.get('locator') ?? '').trim()
    const url = String(fields.get('source-url') ?? '').trim()
    const missingFields = getMissingFields(fields)
    setMissing(missingFields)

    if (missingFields[0]) {
      focusEditorField(form, missingFields[0].toLowerCase())
      return
    }

    const parsedUrl = url ? citationUrlSchema.safeParse(url) : undefined

    if (parsedUrl && !parsedUrl.success) {
      setUrlError(true)
      focusEditorField(form, 'source-url')
      return
    }

    const parsedTopics = parseTopics(
      String(fields.get('topics') ?? ''),
      question?.topics,
    )

    if (!parsedTopics.success) {
      setTopicError(true)
      focusEditorField(form, 'topics')
      return
    }

    const topics = parsedTopics.data
    const citation: typeof sources = book
      ? [{ id: crypto.randomUUID(), kind: 'book', book, author, locator }]
      : []
    const link: typeof sources = parsedUrl?.success
      ? [{ id: crypto.randomUUID(), kind: 'web', url: parsedUrl.data }]
      : []

    const checkedSources = support?.checked_comparison_sources
    const quotationChanged = quotation !== (support?.quotation ?? '')
    const resetChecks = answer !== question?.answer || quotationChanged
    const supportChanged =
      (resetChecks && checkedSources?.length) ||
      citation.length ||
      link.length ||
      quotationChanged ||
      memoryCue !== (support?.memory_cue ?? '')

    return {
      ...(supportChanged && {
        answer_support: {
          ...(!resetChecks &&
            checkedSources && { checked_comparison_sources: checkedSources }),
          quotation,
          memory_cue: memoryCue,
          sources: [...sources, ...citation, ...link],
        },
      }),
      ...(JSON.stringify(topics) !== JSON.stringify(question?.topics ?? []) && {
        topics,
      }),
      ...(personalNote !== (question?.personal_note ?? null) && {
        personal_note: personalNote,
      }),
    }
  }

  const fields = (
    <>
      <EditorSection
        action={!count}
        label={count ? `Sources · ${count}` : 'Add source'}
      >
        {sources.map((source) =>
          source.kind === 'web' ? (
            <a
              key={source.id}
              href={source.url}
              className="min-h-11 wrap-anywhere text-ui-primary underline"
            >
              {source.url}
            </a>
          ) : (
            <bdi className="wrap-anywhere" key={source.id}>
              {source.book} · {source.author} · {source.locator}
            </bdi>
          ),
        )}

        <div className="grid gap-1">
          <label htmlFor="study-source-url">Source URL</label>

          <Input
            id="study-source-url"
            name="source-url"
            type="url"
            maxLength={2048}
            aria-invalid={urlError}
            onChange={({ currentTarget }) => {
              const value = currentTarget.value.trim()
              const valid =
                Boolean(value) && citationUrlSchema.safeParse(value).success

              setHasLink(valid)

              if (!value || valid) setUrlError(false)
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
                  if (!currentTarget.form) return

                  const remaining = getMissingFields(
                    new FormData(currentTarget.form),
                  )
                  setHasBook(
                    Boolean(currentTarget.value.trim()) && !remaining.length,
                  )

                  if (missing.length) setMissing(remaining)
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

        <label className="grid gap-1" htmlFor="study-edit-quotation">
          Quotation
          <textarea
            id="study-edit-quotation"
            name="quotation"
            dir="auto"
            rows={2}
            defaultValue={support?.quotation ?? ''}
            maxLength={answerLimit}
            disabled={busy}
            className="w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2 font-ui-body text-ui-foreground"
          />
        </label>

        <label className="grid gap-1" htmlFor="study-edit-memory-cue">
          Memory cue
          <textarea
            id="study-edit-memory-cue"
            name="memory-cue"
            dir="auto"
            rows={2}
            defaultValue={support?.memory_cue ?? ''}
            maxLength={answerLimit}
            disabled={busy}
            className="w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2 font-ui-body text-ui-foreground"
          />
        </label>
      </EditorSection>

      <EditorSection label="Topics">
        <label htmlFor="study-edit-topics" className="sr-only">
          Topics
        </label>

        <Input
          id="study-edit-topics"
          name="topics"
          dir="auto"
          defaultValue={question?.topics?.join(', ') ?? ''}
          aria-invalid={topicError}
          onChange={({ currentTarget }) => {
            if (topicError)
              setTopicError(
                !parseTopics(currentTarget.value, question?.topics).success,
              )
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
      </EditorSection>

      <EditorSection label="Note">
        <label htmlFor="study-edit-note">Personal note</label>

        <textarea
          id="study-edit-note"
          name="note"
          dir="auto"
          rows={3}
          defaultValue={question?.personal_note ?? ''}
          maxLength={answerLimit}
          disabled={busy}
          className="w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2 font-ui-body"
        />
      </EditorSection>
    </>
  )

  return { fields, readDetails }
}
