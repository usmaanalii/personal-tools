import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import { getSupabaseConfig } from '../../app/supabase-config'
import {
  createDesignReviewStore,
  type DecisionInput,
  type DesignReviewStore,
  type ReviewAccess,
  type SavedDecision,
} from './design-review-store'

const config = getSupabaseConfig()
const publishedStore = config ? createDesignReviewStore(config) : undefined
const prototypeBase = import.meta.env.STORYBOOK_PROTOTYPE_BASE_URL ?? '../'

type ReviewQuestion = {
  readonly id: string
  readonly title: string
  readonly question: string
  readonly options: readonly {
    readonly id: string
    readonly label: string
    readonly evidence?: string
  }[]
  readonly figures: readonly {
    readonly id: string
    readonly src: string
    readonly alt: string
    readonly state: string
    readonly viewport: string
    readonly revision: string
  }[]
}

function getQuestionWithImageLabels(question: ReviewQuestion) {
  const figures = question.figures.map((figure, index) => ({
    ...figure,
    imageLabel: `Image ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[index] ?? index + 1}`,
  }))
  const options = question.options.map((option) => ({
    ...option,
    imageLabel: figures.find(({ id }) => id === option.evidence)?.imageLabel,
  }))

  return { ...question, figures, options }
}

type LabelledReviewQuestion = ReturnType<typeof getQuestionWithImageLabels>

function getAnswerLabel(label: string, imageLabel?: string) {
  return imageLabel ? `${imageLabel} · ${label}` : label
}

function ReviewFigures({
  figures,
  selected = false,
}: {
  readonly figures: LabelledReviewQuestion['figures']
  readonly selected?: boolean
}) {
  if (figures.length === 0) return null

  return (
    <div className="mb-4 grid grid-cols-2 items-start gap-3 sm:flex sm:flex-wrap sm:gap-5">
      {figures.map((figure) => (
        <figure
          key={figure.id}
          aria-label={selected ? 'Selected design' : undefined}
          className={
            selected ? 'col-span-2 m-0 min-w-0 max-w-64' : 'm-0 min-w-0 sm:w-56'
          }
        >
          <a
            href={figure.src}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open screenshot: ${figure.imageLabel} · ${figure.state}`}
            className="block"
          >
            <strong className="mb-1 block text-sm">{figure.imageLabel}</strong>

            <img
              src={figure.src}
              alt={figure.alt}
              loading="lazy"
              className={`box-border block h-auto w-full rounded-ui-control ${selected ? 'border-4 border-ui-primary' : 'border border-ui-border'}`}
            />
          </a>

          <figcaption className="mt-2 text-sm">
            {selected && <strong className="block">Selected design</strong>}
            {figure.state} · {figure.viewport}
          </figcaption>
        </figure>
      ))}
    </div>
  )
}

function getDecisionHref(recordId: string, decisionId: string) {
  const url = new URL('./iframe.html', window.location.href)
  url.searchParams.set('id', `design-history-${recordId}--docs`)
  url.searchParams.set('viewMode', 'docs')
  url.hash = `decision-${decisionId}`

  return url.href
}

function DecisionEntry({
  decision,
  imageLabel,
}: {
  readonly decision: SavedDecision
  readonly imageLabel: string | undefined
}) {
  const anchor = `decision-${decision.id}`

  return (
    <li id={anchor} className="my-3 break-words">
      <strong>{getAnswerLabel(decision.answer_label, imageLabel)}</strong>

      {' · '}

      <time dateTime={decision.decided_at}>
        {decision.decided_at.slice(0, 10)}
      </time>

      {decision.rationale && (
        <p className="whitespace-pre-wrap">{decision.rationale}</p>
      )}

      <a
        href={getDecisionHref(decision.record_id, decision.id)}
        target="_top"
        className="block"
      >
        Link to this decision
      </a>
    </li>
  )
}

function ReviewAnswer({
  question,
  recordId,
  store,
  onSaved,
}: {
  readonly question: LabelledReviewQuestion
  readonly recordId: string
  readonly store: DesignReviewStore
  readonly onSaved: (decision: SavedDecision) => void
}) {
  const [attempt, setAttempt] = useState<DecisionInput>()
  const [status, setStatus] = useState<'ready' | 'saving' | 'failed' | 'saved'>(
    'ready',
  )

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const form = event.currentTarget
    const data = new FormData(form)
    const answer = question.options.find(({ id }) => id === data.get('answer'))

    if (!answer || status === 'saving') return

    const rationale = String(data.get('rationale') ?? '').trim()
    const id =
      attempt?.answer_id === answer.id && attempt.rationale === rationale
        ? attempt.id
        : crypto.randomUUID()
    const decision = {
      id,
      record_id: recordId,
      question_id: question.id,
      answer_id: answer.id,
      answer_label: answer.label,
      rationale,
      evidence_revisions: [
        ...new Set(question.figures.map(({ revision }) => revision)),
      ],
    }

    setAttempt(decision)
    setStatus('saving')

    try {
      const saved = await store.save(decision)
      onSaved(saved)
      form.reset()
      setAttempt(undefined)
      setStatus('saved')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <form onSubmit={publish} className="w-full max-w-xl min-w-0">
      <fieldset
        disabled={status === 'saving'}
        className="m-0 grid min-w-0 gap-2 border-0 p-0"
      >
        <legend
          id={`prompt-${question.id}`}
          className="mb-2 text-base font-semibold"
        >
          {question.question}
        </legend>

        {question.options.map(({ id, label, imageLabel }) => (
          <label
            key={id}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-ui-control border border-ui-border px-3"
          >
            <input
              type="radio"
              name="answer"
              value={id}
              required
              className="size-4 accent-ui-primary"
            />

            {getAnswerLabel(label, imageLabel)}
          </label>
        ))}

        <label className="mt-2 grid gap-1">
          Rationale (optional)
          <textarea
            name="rationale"
            aria-describedby={`prompt-${question.id}`}
            maxLength={2000}
            rows={3}
            className="box-border w-full rounded-ui-control border border-ui-border bg-ui-surface p-3 font-ui-body text-base text-ui-text"
          />
        </label>

        <p className="my-1 text-sm text-ui-muted">
          Your answer and rationale will be public in Design History.
        </p>
      </fieldset>

      <Button
        type="submit"
        aria-disabled={status === 'saving'}
        className="mt-2"
      >
        Publish decision
      </Button>

      <p role="status" className="text-sm">
        {status === 'saving' && 'Publishing…'}

        {status === 'failed' &&
          'Could not publish the decision. Your answer is still here. Try again.'}

        {status === 'saved' && 'Decision published.'}
      </p>
    </form>
  )
}

export function DesignReview({
  recordId,
  questions,
  store = publishedStore,
}: {
  readonly recordId: string
  readonly questions: readonly ReviewQuestion[]
  readonly store?: DesignReviewStore
}) {
  const [entries, setEntries] = useState<readonly SavedDecision[]>([])
  const focusAfterSave = useRef<string | undefined>(undefined)
  const [access, setAccess] = useState<ReviewAccess>('guest')
  const [history, setHistory] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  )

  useEffect(() => {
    if (!store) return

    const controller = new AbortController()
    const unwatch = store.watchAccess(setAccess)

    store.load(recordId, controller.signal).then(
      (loaded) => {
        if (controller.signal.aborted) return

        setEntries((current) => [
          ...current,
          ...loaded.filter(
            (entry) => !current.some(({ id }) => id === entry.id),
          ),
        ])
        setHistory('ready')
      },
      () => {
        if (!controller.signal.aborted) setHistory('failed')
      },
    )

    return () => {
      controller.abort()
      unwatch()
    }
  }, [recordId, store])

  useEffect(() => {
    if (history !== 'ready') return

    const anchor = window.location.hash.slice(1)

    if (anchor.startsWith('decision-'))
      document.getElementById(anchor)?.scrollIntoView()
  }, [history])

  return (
    <section
      id="design-decisions"
      aria-labelledby="design-decisions-heading"
      className="my-10 min-w-0 font-ui-body wrap-anywhere text-ui-text"
    >
      <h2 id="design-decisions-heading">Design decisions</h2>

      {!store && (
        <p>Decision publishing is unavailable in this Storybook build.</p>
      )}

      {store && access === 'guest' && (
        <p>
          <a href={`${prototypeBase}sign-in/`} target="_blank" rel="noreferrer">
            Sign in to publish a decision
          </a>

          {' (opens a new tab). Return here after signing in.'}
        </p>
      )}

      {store && access === 'reader' && (
        <p>Only the design owner can publish an answer.</p>
      )}

      {store && history === 'loading' && (
        <p role="status">Loading published decisions…</p>
      )}

      {store && history === 'failed' && (
        <p role="status">
          Could not load published decisions. Reload this page to try again.
        </p>
      )}

      {questions.map((reviewQuestion) => {
        const question = getQuestionWithImageLabels(reviewQuestion)
        const answers = entries.filter(
          ({ question_id }) => question_id === question.id,
        )
        const [latest] = answers
        const selectedEvidence = question.options.find(
          ({ id }) => id === latest?.answer_id,
        )?.evidence
        const selectedFigures = question.figures.filter(
          ({ id, revision }) =>
            id === selectedEvidence &&
            latest?.evidence_revisions.includes(revision),
        )
        const otherFigures = question.figures.filter(
          (figure) => !selectedFigures.includes(figure),
        )
        const headingId = `review-${question.id}`
        const canPublish = store && access === 'owner' && history === 'ready'
        const summary = canPublish ? 'Change decision' : 'Review question'
        const prompt = canPublish ? (
          <ReviewAnswer
            onSaved={(saved) => {
              focusAfterSave.current = saved.id
              setEntries((current) => [
                saved,
                ...current.filter(({ id }) => id !== saved.id),
              ])
            }}
            question={question}
            recordId={recordId}
            store={store}
          />
        ) : (
          <>
            <p className="font-semibold">{question.question}</p>

            <ul>
              {question.options.map(({ id, label, imageLabel }) => (
                <li key={id}>{getAnswerLabel(label, imageLabel)}</li>
              ))}
            </ul>
          </>
        )

        return (
          <section
            key={question.id}
            aria-labelledby={headingId}
            className="my-8 border-t border-ui-border pt-4"
          >
            <h3 id={headingId}>{question.title}</h3>

            {answers.length > 0 && (
              <ol aria-label={`${question.title} decision history`}>
                {answers.map((decision) => (
                  <DecisionEntry
                    key={decision.id}
                    decision={decision}
                    imageLabel={
                      decision === latest
                        ? selectedFigures[0]?.imageLabel
                        : undefined
                    }
                  />
                ))}
              </ol>
            )}

            <ReviewFigures figures={selectedFigures} selected />

            {latest ? (
              <details key={latest.id}>
                <summary
                  ref={(element) => {
                    if (!element || focusAfterSave.current !== latest.id) return

                    focusAfterSave.current = undefined
                    element.focus()
                  }}
                  className="min-h-11 cursor-pointer rounded-ui-control py-2 font-semibold focus-visible:outline-3 focus-visible:outline-ui-focus"
                >
                  {summary}
                </summary>

                <ReviewFigures figures={otherFigures} />

                {prompt}
              </details>
            ) : (
              <>
                <ReviewFigures figures={question.figures} />

                {prompt}
              </>
            )}
          </section>
        )
      })}
    </section>
  )
}
