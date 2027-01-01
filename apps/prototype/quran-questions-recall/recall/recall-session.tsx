import { Button, Input } from '@scratch-pages/ui'
import { useEffect, useId, useRef, useState } from 'react'
import { pageCount } from '@prototype/src/features/mushaf/mushaf-pages'
import { z } from 'zod'
import { surahNames } from '../../src/features/mushaf/surah-names'
import { focusHeading } from '../focus-heading'
import { getConfirmedPassages } from '@prototype/src/features/study/study-passages'
import {
  type StudyQuestion,
  topicLength,
} from '@prototype/src/features/study/study-question-client'
import {
  getLocalReviewDate,
  difficultyKey,
  getNextReviewMidnight,
  getReviewSchedule,
  tryReadStudyReviews,
  reviewDateFormatter,
  saveStudyReview,
} from '../study-review-schedule'
import { RecallCard } from './recall-card'
import type { useSavedFlags } from './saved-flags'
import {
  RangeSetup,
  RangeCard,
  getRangeSelection,
  getRangeLabel,
} from './range-practice'
import type { ReadingControls } from '@prototype/src/features/mushaf/reading-controls'
import { getRecallLocation } from './recall-location'
import {
  type Rating,
  type PageRange,
  type RecallMode,
  type RecallSession,
  readSession,
  recallMethods,
  sessionLimit,
  writeSession,
} from './session-storage'

const selectionSchema = z.enum([
  'all',
  'surah',
  'topic',
  'random',
  'difficult',
  'range',
])

const rangeReviewDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

function getReviewStatus(dueCount: number, nextReview: string | undefined) {
  if (dueCount === 1) return '1 question due for review.'
  if (dueCount > 1) return `${dueCount} questions due for review.`
  if (!nextReview) return 'No questions are scheduled yet.'

  return `Next review is ${reviewDateFormatter.format(new Date(nextReview))}.`
}

function getRandomQuestions(
  questions: readonly StudyQuestion[],
  count: number,
): readonly StudyQuestion[] {
  if (count === 0 || questions.length === 0) return []

  const index = Math.floor(Math.random() * questions.length)
  const question = questions[index]
  if (!question) return []

  const remaining = [
    ...questions.slice(0, index),
    ...questions.slice(index + 1),
  ]

  return [question, ...getRandomQuestions(remaining, count - 1)]
}

export function StudyRecallSession({
  saved,
  savedReview = false,
  reading,
  returnHref,
  accountId,
  questionId,
  questions,
}: {
  readonly accountId: string
  readonly saved: ReturnType<typeof useSavedFlags>
  readonly savedReview?: boolean
  readonly questionId: string | undefined
  readonly reading: ReadingControls
  readonly returnHref: string
  readonly questions: readonly StudyQuestion[]
}) {
  const storageKey = `study-recall:${accountId}:${questionId ?? 'library'}`
  const [session, setSession] = useState(() =>
    savedReview ? undefined : readSession(storageKey),
  )
  const [paused, setPaused] = useState(false)
  const [initialRange, setInitialRange] = useState<RecallSession['range']>()
  const [saveFailed, setSaveFailed] = useState(false)
  const [selection, setSelection] =
    useState<z.infer<typeof selectionSchema>>('all')
  const [surah, setSurah] = useState('')
  const [topic, setTopic] = useState('')
  const [method, setMethod] = useState<RecallMode>('explanation')
  const [difficultIds, setDifficultIds] = useState<readonly string[]>()
  const [difficultyUnavailable, setDifficultyUnavailable] = useState(false)
  const [reviews, setReviews] = useState(() => tryReadStudyReviews(accountId))
  const [today, setToday] = useState(() => getLocalReviewDate(new Date()))
  const topicInputId = useId()
  const dueStatusId = useId()
  const selectionInput = useRef<HTMLSelectElement>(null)
  const answered = questions.filter(
    ({ id, answer }) =>
      (!questionId || id === questionId) && Boolean(answer?.trim()),
  )
  const wordQuestions = answered.filter((question) =>
    getRecallLocation(question, 'missing-word'),
  )
  const normalisedTopic = topic.trim().toLowerCase()
  const eligible = answered.filter((question) => {
    if (selection === 'surah') {
      return getConfirmedPassages(question).some(
        (passage) => passage.surah === Number(surah),
      )
    }

    if (selection === 'topic') {
      return question.topics?.some(
        (label) => label.toLowerCase() === normalisedTopic,
      )
    }

    if (selection === 'difficult') {
      return difficultIds?.includes(question.id)
    }

    return true
  })
  const eligibleWords = wordQuestions.filter((question) =>
    eligible.includes(question),
  )
  const practiceMethod = eligibleWords.length ? method : 'explanation'
  const questionLabel = eligible.length === 1 ? 'question' : 'questions'
  const availability =
    selection === 'difficult' && !difficultIds
      ? 'Could not load difficult questions. Choose another group or clear selection.'
      : `${eligible.length} answered ${questionLabel} available.`
  const schedules = new Map(
    answered.map(({ id }) => [
      id,
      getReviewSchedule(
        reviews?.filter((review) => review.questionId === id) ?? [],
      ),
    ]),
  )
  const scheduledQuestions = answered
    .flatMap((question) => {
      const schedule = schedules.get(question.id)

      return schedule ? [{ question, dueOn: schedule.dueOn }] : []
    })
    .sort((left, right) => left.dueOn.localeCompare(right.dueOn))
  const dueQuestions = scheduledQuestions
    .filter(({ dueOn }) => dueOn <= today)
    .map(({ question }) => question)
  const nextReview = scheduledQuestions[0]?.dueOn
  const missingWord = session?.mode === 'missing-word'
  const savedIds = new Set(saved.flags.map(({ id }) => id))
  const queue = session?.queue ?? []
  const range = session?.range
  const pool = missingWord ? wordQuestions : answered
  const queueIds = new Set(queue.map(({ id }) => id))
  const rangePool = savedReview
    ? pool.filter(({ id }) => queueIds.has(id))
    : pool
  const rangeSelection = range && getRangeSelection(rangePool, range)
  const available = rangeSelection?.questions ?? pool
  const flagged = queue.filter(
    (item) =>
      savedIds.has(item.id) &&
      item.rating !== 'skipped' &&
      available.some(({ id }) => id === item.id),
  )

  const index = queue.findIndex(({ rating }) => !rating)
  const pending = queue[index]
  const current = available.find(({ id }) => id === pending?.id)
  const protectedQuestions = available.filter(({ id }) =>
    queue.some(
      (item) =>
        item.id === id &&
        id !== pending?.id &&
        (!item.rating || savedIds.has(id)),
    ),
  )

  useEffect(() => {
    const nextMidnight = getNextReviewMidnight(today)
    const timer = window.setTimeout(
      () => setToday(getLocalReviewDate(new Date())),
      nextMidnight.getTime() - Date.now(),
    )

    return () => window.clearTimeout(timer)
  }, [today])

  function chooseQuestions(value: string) {
    const next = selectionSchema.parse(value)
    setSelection(next)
    if (next !== 'difficult') return

    try {
      setDifficultIds(
        answered
          .filter(
            ({ id }) =>
              localStorage.getItem(difficultyKey(accountId, id)) === '1',
          )
          .map(({ id }) => id),
      )
      setDifficultyUnavailable(false)
    } catch {
      setDifficultIds(undefined)
    }
  }

  function saveSession(next: RecallSession | undefined) {
    setSession(next)

    if (savedReview) return

    try {
      writeSession(storageKey, next)

      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }

  function startRange(bounds: PageRange, entries: readonly StudyQuestion[]) {
    saveSession({
      range: bounds,
      retryFlagged: savedReview,
      mode: 'explanation',
      id: crypto.randomUUID(),
      queue: entries.map(({ id }) => ({ id })),
    })
  }

  function startSession(mode: RecallMode, entries: readonly StudyQuestion[]) {
    saveSession({
      id: crypto.randomUUID(),
      mode,
      queue: entries.slice(0, sessionLimit).map(({ id }) => ({ id })),
    })
  }

  function startManualRecall(
    mode: RecallMode,
    entries: readonly StudyQuestion[],
  ) {
    startSession(
      mode,
      selection === 'random'
        ? getRandomQuestions(entries, sessionLimit)
        : entries,
    )
  }

  function recordRating(
    id: string,
    sessionId: string | undefined,
    rating: Rating,
  ) {
    if (rating === 'skipped') return rating

    try {
      const saved = saveStudyReview(
        accountId,
        id,
        sessionId ?? `legacy:${questionId ?? 'library'}`,
        rating,
        new Date(),
      )

      setReviews(tryReadStudyReviews(accountId))

      return saved
    } catch {
      setReviews(undefined)

      return rating
    }
  }

  function updateQuestion(next: RecallSession['queue'][number]) {
    if (!session) return

    saveSession({
      ...session,
      queue: queue.map((item) => (item.id === next.id ? next : item)),
    })
  }

  function finishQuestion(submitted: Rating) {
    if (!session || !pending) return

    if (session.retryFlagged) {
      if (submitted !== 'skipped')
        saved.setFlag(pending.id, submitted === 'again')

      updateQuestion({
        ...pending,
        rating: submitted,
      })

      return
    }

    const rating = recordRating(pending.id, session.id, submitted)

    updateQuestion({ ...pending, rating })

    if (rating === 'skipped') return

    try {
      const key = difficultyKey(accountId, pending.id)
      if (rating === 'again') localStorage.setItem(key, '1')
      else localStorage.removeItem(key)

      setDifficultyUnavailable(false)
    } catch {
      setDifficultyUnavailable(true)
    }

    setDifficultIds((ids = []) =>
      rating === 'again'
        ? [...new Set([...ids, pending.id])]
        : ids.filter((id) => id !== pending.id),
    )
  }

  const complete = queue.length > 0 && !pending
  const showRange = range && !savedReview && !paused && (current || complete)
  const skipped = queue.filter(({ rating }) => rating === 'skipped').length
  const recalled = queue.filter(({ rating }) => rating === 'recalled').length

  function getNextRangeReview() {
    if (session?.retryFlagged) return

    const rated = new Set(
      queue.filter(({ rating }) => rating !== 'skipped').map(({ id }) => id),
    )
    const next = scheduledQuestions.find(({ question }) =>
      rated.has(question.id),
    )

    return next && rangeReviewDate.format(new Date(next.dueOn))
  }

  const rangeReview = range && complete && getNextRangeReview()

  const flag = pending && !session?.retryFlagged && (
    <Button
      size="compact"
      variant="ghost"
      icon="bookmark"
      aria-label="Flag question"
      aria-pressed={savedIds.has(pending.id)}
      onClick={() => saved.setFlag(pending.id, !savedIds.has(pending.id))}
    >
      {savedIds.has(pending.id) ? 'Flagged' : 'Flag'}
    </Button>
  )
  const pause = (
    <Button variant="ghost" size="compact" onClick={() => setPaused(true)}>
      Pause
    </Button>
  )

  if (savedReview && range && !pending) {
    const inside = getRangeSelection(saved.flags, range).questions.length
    const total = getRangeSelection(saved.flags, {
      ...range,
      from: 1,
      to: pageCount,
    }).questions.length

    return (
      <section className="grid gap-3">
        <h2
          ref={focusHeading}
          tabIndex={-1}
          className="m-0 font-ui-heading text-xl font-bold"
        >
          Review complete
        </h2>

        <p>
          {total
            ? `${inside} still flagged in this range · ${total - inside} outside`
            : 'No flags left in this edition.'}
        </p>

        <Button onClick={() => saveSession(undefined)}>Saved flags</Button>

        <a
          href={returnHref}
          className="inline-flex min-h-11 items-center justify-self-start text-ui-primary underline"
        >
          Finish and return to reading
        </a>
      </section>
    )
  }

  if (savedReview && !session) {
    return (
      <section className="grid gap-3" aria-labelledby="saved-flags-title">
        <h2
          id="saved-flags-title"
          ref={focusHeading}
          tabIndex={-1}
          className="m-0 font-ui-heading text-xl font-bold"
        >
          Saved flags ({saved.flags.length})
        </h2>

        <a
          href={returnHref}
          className="inline-flex min-h-11 items-center justify-self-start text-ui-primary underline"
        >
          Read without rating
        </a>

        <RangeSetup
          savedReview
          initial={undefined}
          questions={saved.flags}
          reading={reading}
          onStart={startRange}
        />
      </section>
    )
  }

  return (
    <section className="grid gap-3" aria-labelledby="study-recall-title">
      <h2
        id="study-recall-title"
        className={
          showRange ? 'sr-only' : 'mb-0 font-ui-heading text-xl font-bold'
        }
        ref={session ? undefined : focusHeading}
        tabIndex={-1}
      >
        Practise recall
      </h2>

      {saveFailed && (
        <p role="status">
          Progress since the last save will be lost if you refresh.
        </p>
      )}

      {(difficultyUnavailable || !reviews) && (
        <p role="alert">
          {difficultyUnavailable &&
            'Could not update difficult questions in this browser.'}

          {difficultyUnavailable && !reviews && ' '}

          {!reviews && 'Could not save or load review dates in this browser.'}
        </p>
      )}

      {paused && session?.range && (
        <>
          <p>
            Pages {session.range.from}–{session.range.to} · Question {index + 1}{' '}
            of {queue.length}
          </p>

          <Button
            variant="outline"
            onClick={() => {
              setInitialRange(session.range)
              setSelection('range')
              setPaused(false)
              saveSession(undefined)
            }}
          >
            Change range
          </Button>
        </>
      )}

      {paused && (
        <Button
          className="justify-self-start"
          ref={(button) => button?.focus()}
          onClick={() => setPaused(false)}
        >
          Resume
        </Button>
      )}

      {!paused && current && session && pending && (
        <>
          {session.range ? (
            <RangeCard
              available={available}
              flag={flag}
              pause={pause}
              reviewPages={savedReview ? rangeSelection?.pages : undefined}
              key={current.id}
              reading={reading}
              range={session.range}
              retryFlagged={Boolean(session.retryFlagged)}
              current={current}
              pending={protectedQuestions}
              position={index + 1}
              total={queue.length}
              onRate={finishQuestion}
            />
          ) : (
            <RecallCard
              reading={reading}
              key={current.id}
              current={current}
              protectedQuestions={protectedQuestions}
              mode={session.mode}
              position={index + 1}
              total={queue.length}
              retryFlagged={Boolean(session.retryFlagged)}
              onRate={finishQuestion}
            />
          )}

          {!range && (
            <div className="flex flex-wrap gap-2">
              {flag}

              {pause}
            </div>
          )}
        </>
      )}

      {!paused && pending && !current && (
        <>
          <h3 className="font-semibold" tabIndex={-1} ref={focusHeading}>
            Question {index + 1} of {queue.length}
          </h3>

          <p>This question is no longer available.</p>

          <Button
            icon="forward"
            size="compact"
            variant="ghost"
            className="justify-self-start"
            onClick={() => finishQuestion('skipped')}
          >
            Skip question
          </Button>
        </>
      )}

      {session && complete && (
        <>
          {range ? (
            <div className="grid gap-1 pb-3">
              <p className="m-0 text-sm text-ui-muted">
                {getRangeLabel(range)}
              </p>

              <h3
                className="m-0 font-ui-heading text-2xl font-bold"
                tabIndex={-1}
                ref={focusHeading}
              >
                {recalled} of {queue.length} recalled
              </h3>

              {skipped > 0 && (
                <p className="m-0 text-ui-muted">Skipped: {skipped}</p>
              )}

              {rangeReview && (
                <p className="m-0 text-ui-muted">Next review {rangeReview}</p>
              )}
            </div>
          ) : (
            <>
              <h3
                className="m-0 font-semibold"
                tabIndex={-1}
                ref={focusHeading}
              >
                Session summary
              </h3>

              <div className="flex flex-wrap gap-x-4 font-semibold">
                <span>Practised: {queue.length - skipped}</span>

                <span>Flagged: {flagged.length}</span>
              </div>
            </>
          )}

          {flagged.length > 0 && (
            <Button
              icon={range ? undefined : 'bookmark'}
              className={range ? '' : 'justify-self-start'}
              onClick={() =>
                saveSession({
                  ...session,
                  retryFlagged: true,
                  queue: flagged.map(({ id }) => ({ id })),
                })
              }
            >
              {range
                ? `Practise flagged (${flagged.length})`
                : 'Practise flagged'}
            </Button>
          )}

          {!range && !session.retryFlagged && (
            <div className="grid gap-2 text-sm text-ui-muted">
              <div className="flex flex-wrap gap-x-4">
                <span>Recalled: {recalled}</span>

                <span>
                  Try again:{' '}
                  {queue.filter(({ rating }) => rating === 'again').length}
                </span>

                <span>Skipped: {skipped}</span>
              </div>

              {queue.map(({ id, rating }, index) => {
                const schedule = schedules.get(id)
                if (!schedule || rating === 'skipped') return null

                const reason =
                  schedule.rating === 'recalled' ? 'Recalled' : 'Try again'
                const date = reviewDateFormatter.format(
                  new Date(schedule.dueOn),
                )

                return (
                  <p key={id} className="m-0">
                    Question {index + 1} is due {date} after {reason}.
                  </p>
                )
              })}
            </div>
          )}

          {range ? (
            <>
              <a
                href={returnHref}
                onClick={() => saveSession(undefined)}
                className={`inline-flex min-h-11 items-center justify-center rounded-ui-control px-4 py-3 font-bold no-underline! focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ui-focus ${flagged.length ? 'text-ui-primary' : 'bg-ui-primary text-ui-on-primary hover:bg-ui-primary-hover'}`}
              >
                Return to reading
              </a>

              <Button
                variant="ghost"
                disabled={!available.length}
                onClick={() => startRange(range, available)}
              >
                Repeat range
              </Button>
            </>
          ) : (
            <Button
              icon="reset"
              size="compact"
              variant="ghost"
              className="justify-self-start"
              onClick={() => saveSession(undefined)}
            >
              Practise again
            </Button>
          )}
        </>
      )}

      {queue.length > 0 && !showRange && (
        <a
          href={returnHref}
          className="inline-flex min-h-11 items-center justify-self-start text-ui-primary underline"
          onClick={() => saveSession(undefined)}
        >
          Finish and return to reading
        </a>
      )}

      {queue.length === 0 && answered.length > 0 && (
        <>
          {!questionId && reviews && selection !== 'range' && (
            <div className="grid gap-2">
              <p id={dueStatusId} aria-live="polite">
                {getReviewStatus(dueQuestions.length, nextReview)}
              </p>

              <Button
                icon="play"
                size="compact"
                aria-describedby={dueStatusId}
                className="justify-self-start"
                variant="ghost"
                disabled={dueQuestions.length === 0}
                onClick={() => startSession('explanation', dueQuestions)}
              >
                Review due questions
              </Button>
            </div>
          )}

          {!questionId && (
            <div className="grid max-w-sm gap-3">
              <label className="grid gap-1">
                Choose questions
                <select
                  className="ui-field w-full"
                  ref={selectionInput}
                  value={selection}
                  onChange={(event) =>
                    chooseQuestions(event.currentTarget.value)
                  }
                >
                  <option value="all">All answered questions</option>

                  <option value="range">Page range</option>

                  <option value="surah">By Surah</option>

                  <option value="topic">By topic</option>

                  <option value="difficult">Difficult questions</option>

                  <option value="random">Random selection</option>
                </select>
              </label>

              {selection === 'surah' && (
                <label className="grid gap-1">
                  Surah
                  <select
                    className="ui-field w-full"
                    value={surah}
                    onChange={(event) => setSurah(event.currentTarget.value)}
                  >
                    <option value="">Choose a Surah</option>

                    {surahNames.map((name, index) => (
                      <option key={name} lang="ar" value={index + 1}>
                        {index + 1} · {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {selection === 'topic' && (
                <label className="grid gap-1" htmlFor={topicInputId}>
                  Topic
                  <Input
                    id={topicInputId}
                    dir="auto"
                    value={topic}
                    maxLength={topicLength}
                    onChange={(event) => setTopic(event.currentTarget.value)}
                  />
                </label>
              )}
            </div>
          )}

          {selection === 'range' && (
            <RangeSetup
              initial={initialRange}
              questions={answered}
              reading={reading}
              onStart={startRange}
            />
          )}
        </>
      )}

      {queue.length === 0 && answered.length > 0 && selection !== 'range' && (
        <>
          <p role="status">{availability}</p>

          {eligibleWords.length > 0 && (
            <fieldset className="m-0 grid gap-2 border-0 p-0">
              <legend className="font-semibold">Recall method</legend>

              {recallMethods.map((option) => (
                <label
                  key={option}
                  className="flex min-h-11 items-center gap-3"
                >
                  <input
                    type="radio"
                    name="method"
                    className="size-5 accent-ui-primary focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ui-focus"
                    checked={method === option}
                    onChange={() => setMethod(option)}
                  />

                  {option === 'explanation' ? 'Explanation' : 'Missing word'}
                </label>
              ))}
            </fieldset>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              icon="play"
              size="compact"
              disabled={eligible.length === 0}
              onClick={() =>
                startManualRecall(
                  practiceMethod,
                  practiceMethod === 'missing-word' ? eligibleWords : eligible,
                )
              }
            >
              Start recall
            </Button>

            {selection !== 'all' && (
              <Button
                icon="reset"
                size="compact"
                variant="ghost"
                onClick={() => {
                  setSelection('all')
                  setSurah('')
                  setTopic('')
                  selectionInput.current?.focus()
                }}
              >
                Clear selection
              </Button>
            )}
          </div>
        </>
      )}

      {queue.length === 0 && answered.length === 0 && (
        <p>Save an answer in the Library to start recall.</p>
      )}
    </section>
  )
}
