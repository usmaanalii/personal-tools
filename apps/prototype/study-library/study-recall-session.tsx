import { Button, Input } from '@scratch-pages/ui'
import { useEffect, useId, useRef, useState } from 'react'
import { z } from 'zod'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import { createQuranFoundationSource } from '../src/features/mushaf/quran-foundation-source'
import { surahNames } from '../src/features/mushaf/surah-names'
import { getStudyPassageWord } from './study-mushaf-location'
import { formatPassage, getConfirmedPassages } from './study-passages'
import { type StudyQuestion, topicLength } from './study-question-client'
import {
  getLocalReviewDate,
  getNextReviewMidnight,
  getReviewSchedule,
  readStudyReviews,
  saveStudyReview,
} from './study-review-schedule'
import { StudyVisualAnswer } from './study-visual-answer'

const sessionLimit = 5
const ratingSchema = z.enum(['recalled', 'again', 'skipped'])
const queueSchema = z
  .array(z.object({ id: z.uuid(), rating: ratingSchema.optional() }))
  .max(sessionLimit)
  .refine(
    (entries) => new Set(entries.map(({ id }) => id)).size === entries.length,
  )

const modeSchema = z.enum(['explanation', 'missing-word'])
const sessionSchema = z.object({
  id: z.uuid().optional(),
  mode: modeSchema,
  queue: queueSchema,
})
const selectionSchema = z.enum(['all', 'surah', 'topic', 'random', 'difficult'])
const selectClass =
  'min-h-11 w-full rounded-ui-control border border-ui-border bg-ui-surface px-2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ui-focus'

type Rating = z.infer<typeof ratingSchema>
type RecallMode = z.infer<typeof modeSchema>
type RecallSession = Readonly<z.infer<typeof sessionSchema>>

const reviewDateFormatter = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeZone: 'UTC',
})

function getReviewStatus(dueCount: number, nextReview: string | undefined) {
  if (dueCount === 1) return '1 question due for review.'
  if (dueCount > 1) return `${dueCount} questions due for review.`
  if (!nextReview) return 'No questions are scheduled yet.'

  return `Next review is ${reviewDateFormatter.format(new Date(nextReview))}.`
}

function readReviews(accountId: string) {
  try {
    return readStudyReviews(accountId)
  } catch {
    return undefined
  }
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

function readSession(storageKey: string): RecallSession | undefined {
  try {
    const stored = sessionStorage.getItem(storageKey)

    return stored ? sessionSchema.safeParse(JSON.parse(stored)).data : undefined
  } catch {
    return undefined
  }
}

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus()
}

function getRecallLocation(question: StudyQuestion, mode: RecallMode) {
  const { page, edition, surah, aayah, word, passages } = question
  const needsWord = mode === 'missing-word'
  const reference =
    surah !== null && aayah !== null ? `${surah}:${aayah}` : undefined

  if (page !== null && (!needsWord || word)) {
    return {
      page,
      edition,
      word,
      reference,
    }
  }

  const passage = passages?.find(
    ({ location }) => location && (!needsWord || location.occurrence),
  )
  if (!passage?.location) return undefined

  return {
    page: passage.location.page,
    edition: passage.location.edition,
    word: getStudyPassageWord(passage),
    reference: formatPassage(passage),
  }
}

function RecallPassage({
  page,
  edition,
  reference,
  concealedWord,
}: {
  readonly page: number
  readonly edition: StudyQuestion['edition']
  readonly reference: string | undefined
  readonly concealedWord: StudyQuestion['word'] | undefined
}) {
  const [foundation] = useState(() =>
    edition === 'foundation-1441h' ? createQuranFoundationSource() : undefined,
  )

  return (
    <div>
      <p className="font-semibold">
        {foundation ? 'Quran Foundation 1441H' : 'QUL 1421H'} · Page {page}
        {reference && (
          <>
            {' '}
            · <bdi>{reference}</bdi>
          </>
        )}
      </p>
      <MushafPage
        number={page}
        source={foundation}
        concealedWord={concealedWord ?? undefined}
      />
    </div>
  )
}

function RecallCard({
  current,
  mode,
  position,
  total,
  onRate,
}: {
  readonly current: StudyQuestion
  readonly mode: RecallMode
  readonly position: number
  readonly total: number
  readonly onRate: (rating: Rating) => void
}) {
  const [revealed, setRevealed] = useState(false)
  const location = getRecallLocation(current, mode)
  const missingWord = mode === 'missing-word'

  return (
    <>
      <h3 className="font-semibold" tabIndex={-1} ref={focusHeading}>
        Question {position} of {total}
      </h3>
      <p>
        {missingWord
          ? 'Recall the missing word.'
          : 'Recall the saved explanation.'}
      </p>
      {location && (
        <RecallPassage
          page={location.page}
          edition={location.edition}
          reference={location.reference}
          concealedWord={missingWord && !revealed ? location.word : undefined}
        />
      )}
      {revealed ? (
        <section className="grid gap-3" aria-labelledby="study-recall-answer">
          <h4 id="study-recall-answer" tabIndex={-1} ref={focusHeading}>
            Answer
          </h4>
          <p className="wrap-anywhere font-semibold" dir="auto">
            {current.display_title ?? current.question}
          </p>
          <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
            {current.answer}
          </p>
          {current.answer_support?.memory_cue && (
            <div>
              <p className="font-semibold">Memory cue</p>
              <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
                {current.answer_support.memory_cue}
              </p>
            </div>
          )}
          {current.capture_details?.blocks && (
            <StudyVisualAnswer blocks={current.capture_details.blocks} />
          )}
          {current.image_data && current.image_description && (
            <img
              src={current.image_data}
              alt={current.image_description}
              className="max-h-80 max-w-full object-contain"
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onRate('recalled')}>Recalled</Button>
            <Button variant="outline" onClick={() => onRate('again')}>
              Try again
            </Button>
          </div>
        </section>
      ) : (
        <Button
          className="justify-self-start"
          onClick={() => setRevealed(true)}
        >
          Reveal answer
        </Button>
      )}
    </>
  )
}

export function StudyRecallSession({
  accountId,
  questionId,
  questions,
}: {
  readonly accountId: string
  readonly questionId: string | undefined
  readonly questions: readonly StudyQuestion[]
}) {
  const storageKey = `study-recall:${accountId}:${questionId ?? 'library'}`
  const [session, setSession] = useState(() => readSession(storageKey))
  const [saveFailed, setSaveFailed] = useState(false)
  const [selection, setSelection] =
    useState<z.infer<typeof selectionSchema>>('all')
  const [surah, setSurah] = useState('')
  const [topic, setTopic] = useState('')
  const [difficultIds, setDifficultIds] = useState<readonly string[]>([])
  const [difficultyUnavailable, setDifficultyUnavailable] = useState(false)
  const [reviews, setReviews] = useState(() => readReviews(accountId))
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
      return difficultIds.includes(question.id)
    }

    return true
  })
  const eligibleWords = wordQuestions.filter((question) =>
    eligible.includes(question),
  )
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
  const queue = session?.queue ?? []

  const index = queue.findIndex(({ rating }) => !rating)
  const pending = queue[index]
  const current = (missingWord ? wordQuestions : answered).find(
    ({ id }) => id === pending?.id,
  )

  useEffect(() => {
    const nextMidnight = getNextReviewMidnight(today)
    const timer = window.setTimeout(
      () => setToday(getLocalReviewDate(new Date())),
      nextMidnight.getTime() - Date.now(),
    )

    return () => window.clearTimeout(timer)
  }, [today])

  function difficultyKey(id: string) {
    return `study-recall-difficult:${accountId}:${id}`
  }

  function chooseQuestions(value: string) {
    const next = selectionSchema.parse(value)
    setSelection(next)
    if (next !== 'difficult') return

    try {
      setDifficultIds(
        answered
          .filter(({ id }) => localStorage.getItem(difficultyKey(id)) === '1')
          .map(({ id }) => id),
      )
      setDifficultyUnavailable(false)
    } catch {
      setDifficultyUnavailable(true)
    }
  }

  function saveSession(next: RecallSession | undefined) {
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next))
      else sessionStorage.removeItem(storageKey)

      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }

    setSession(next)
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
      setReviews(readStudyReviews(accountId))

      return saved
    } catch {
      setReviews(undefined)

      return rating
    }
  }

  function finishQuestion(submitted: Rating) {
    if (!session || !pending) return

    const rating = recordRating(pending.id, session.id, submitted)
    saveSession({
      ...session,
      queue: queue.map((item) =>
        item.id === pending.id ? { ...item, rating } : item,
      ),
    })

    if (rating === 'skipped') return

    try {
      const key = difficultyKey(pending.id)
      if (rating === 'again') localStorage.setItem(key, '1')
      else localStorage.removeItem(key)

      setDifficultyUnavailable(false)
    } catch {
      setDifficultyUnavailable(true)
    }

    setDifficultIds((ids) =>
      rating === 'again'
        ? [...new Set([...ids, pending.id])]
        : ids.filter((id) => id !== pending.id),
    )
  }

  return (
    <section className="grid gap-3" aria-labelledby="study-recall-title">
      <h2
        id="study-recall-title"
        className="font-ui-heading text-xl font-bold"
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
      {current && session && (
        <RecallCard
          key={current.id}
          current={current}
          mode={session.mode}
          position={index + 1}
          total={queue.length}
          onRate={finishQuestion}
        />
      )}
      {pending && !current && (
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
      {queue.length > 0 && !pending && (
        <>
          <h3 className="font-semibold" tabIndex={-1} ref={focusHeading}>
            Session summary
          </h3>
          <p>
            Recalled:{' '}
            {queue.filter(({ rating }) => rating === 'recalled').length}
          </p>
          <p>
            Try again: {queue.filter(({ rating }) => rating === 'again').length}
          </p>
          <p>
            Skipped: {queue.filter(({ rating }) => rating === 'skipped').length}
          </p>
          {queue.map(({ id, rating }, index) => {
            const schedule = schedules.get(id)
            if (!schedule || rating === 'skipped') return null

            const reason =
              schedule.rating === 'recalled' ? 'Recalled' : 'Try again'
            const date = reviewDateFormatter.format(new Date(schedule.dueOn))

            return (
              <p key={id}>
                Question {index + 1} is due {date} after {reason}.
              </p>
            )
          })}
          <Button
            icon="reset"
            size="compact"
            variant="ghost"
            className="justify-self-start"
            onClick={() => saveSession(undefined)}
          >
            Practise again
          </Button>
        </>
      )}
      {queue.length === 0 && answered.length > 0 && (
        <>
          {!questionId && reviews && (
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
                  className={selectClass}
                  ref={selectionInput}
                  value={selection}
                  onChange={(event) =>
                    chooseQuestions(event.currentTarget.value)
                  }
                >
                  <option value="all">All answered questions</option>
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
                    className={selectClass}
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
          <p role="status">
            {eligible.length} answered{' '}
            {eligible.length === 1 ? 'question' : 'questions'} available.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              icon="play"
              size="compact"
              disabled={eligible.length === 0}
              onClick={() => startManualRecall('explanation', eligible)}
            >
              Start recall
            </Button>
            {eligibleWords.length > 0 && (
              <Button
                icon="play"
                size="compact"
                variant="ghost"
                onClick={() => startManualRecall('missing-word', eligibleWords)}
              >
                Start missing-word recall
              </Button>
            )}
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
