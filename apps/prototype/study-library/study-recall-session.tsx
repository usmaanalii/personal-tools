import { Button } from '@scratch-pages/ui'
import { useState } from 'react'
import { z } from 'zod'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import { createQuranFoundationSource } from '../src/features/mushaf/quran-foundation-source'
import { getStudyPassageWord } from './study-mushaf-location'
import { formatPassage } from './study-passages'
import type { StudyQuestion } from './study-question-client'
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
const sessionSchema = z.object({ mode: modeSchema, queue: queueSchema })

type Rating = z.infer<typeof ratingSchema>
type RecallMode = z.infer<typeof modeSchema>
type RecallSession = Readonly<z.infer<typeof sessionSchema>>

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

  if (page !== null && (!needsWord || word)) {
    return {
      page,
      edition,
      word,
      reference:
        surah !== null && aayah !== null ? `${surah}:${aayah}` : undefined,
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
  const answered = questions.filter(
    ({ id, answer }) =>
      (!questionId || id === questionId) && Boolean(answer?.trim()),
  )
  const wordQuestions = answered.filter((question) =>
    getRecallLocation(question, 'missing-word'),
  )
  const missingWord = session?.mode === 'missing-word'
  const queue = session?.queue ?? []

  const index = queue.findIndex(({ rating }) => !rating)
  const pending = queue[index]
  const current = (missingWord ? wordQuestions : answered).find(
    ({ id }) => id === pending?.id,
  )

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
      mode,
      queue: entries.slice(0, sessionLimit).map(({ id }) => ({ id })),
    })
  }

  function finishQuestion(rating: Rating) {
    if (!session || !pending) return

    saveSession({
      mode: session.mode,
      queue: queue.map((item) =>
        item.id === pending.id ? { ...item, rating } : item,
      ),
    })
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
          <Button
            className="justify-self-start"
            onClick={() => saveSession(undefined)}
          >
            Practise again
          </Button>
        </>
      )}
      {queue.length === 0 && answered.length > 0 && (
        <>
          <p>
            {answered.length} answered{' '}
            {answered.length === 1 ? 'question' : 'questions'} available.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => startSession('explanation', answered)}>
              Start recall
            </Button>
            {wordQuestions.length > 0 && (
              <Button
                variant="outline"
                onClick={() => startSession('missing-word', wordQuestions)}
              >
                Start missing-word recall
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
