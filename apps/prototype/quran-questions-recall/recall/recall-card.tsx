import { Button } from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import { type ReactNode, useState } from 'react'
import {
  MushafPage,
  type WordReference,
} from '../../src/features/mushaf/mushaf-page'
import type { ReadingControls } from '@prototype/src/features/mushaf/reading-controls'
import { createEditionSource } from '../../src/features/mushaf/edition-source'
import { defaultQulEdition } from '../../src/features/mushaf/mushaf-source'
import { focusHeading } from '../focus-heading'
import { isQafHistory, SavedAnswerText } from '../qaf-answer'
import {
  getSavedAnswer,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import { StudyVisualAnswer } from '@prototype/src/features/study/study-visual-answer'
import {
  exposesAnswer,
  exposesOccurrence,
  getComparisonMatch,
  getRecallTargets,
} from '../mushaf/recall-targets'
import type { SavedComparison } from '@prototype/src/features/study/qaf-comparison'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import { getRecallLocation } from './recall-location'
import { SequenceStudy } from '../sequence-study'
import type { Rating, RecallMode } from './session-storage'

function RecallPassage({
  reading,
  page,
  edition,
  reference,
  concealedWords,
}: {
  readonly page: number
  readonly reading: ReadingControls
  readonly edition: StudyQuestion['edition']
  readonly reference: string | undefined
  readonly concealedWords: readonly WordReference[]
}) {
  const [source] = useState(() =>
    createEditionSource(edition ?? defaultQulEdition),
  )

  return (
    <div>
      <p className="font-semibold">
        Page {page}
        {reference && (
          <>
            {' '}
            · <bdi>{reference}</bdi>
          </>
        )}
      </p>

      <MushafPage
        reading={reading}
        number={page}
        source={source}
        concealedWords={concealedWords}
      />
    </div>
  )
}

function ComparisonPassages({
  children,
  onSkip,
  comparison,
  retryFlagged,
  instruction,
  passages,
  reading,
  revealed,
  protectedQuestions,
}: {
  readonly children: ReactNode
  readonly onSkip: () => void
  readonly comparison: SavedComparison
  readonly retryFlagged: boolean
  readonly instruction: string
  readonly passages: StudyQuestion['passages']
  readonly reading: ReadingControls
  readonly revealed: boolean
  readonly protectedQuestions: readonly StudyQuestion[]
}) {
  const { left, right } = comparison.entry.data
  const [selected, select] = useState(retryFlagged ? left : undefined)
  const client = useAccountQueryClient()
  const edition =
    passages?.find((passage) => passage.location)?.location?.edition ??
    defaultQulEdition
  const targets = useQuery(
    {
      enabled: Boolean(selected),
      queryKey: [
        'recall-comparison',
        comparison.entry,
        comparison.matches,
        passages,
        protectedQuestions.map(({ capture_details }) => [
          capture_details?.explanation?.entry,
          capture_details?.explanation?.spans,
          capture_details?.sequence?.entry.data.steps,
        ]),
      ],
      queryFn: () =>
        getRecallTargets(
          comparison,
          passages,
          createEditionSource(edition),
          protectedQuestions,
        ),
    },
    client,
  )
  const references = (
    <div dir="rtl" className="flex gap-2">
      {[left, right].map((reference) => (
        <Button
          key={reference}
          variant="ghost"
          size="compact"
          aria-pressed={reference === selected}
          onClick={() => select(reference)}
        >
          <bdi dir="ltr">{reference}</bdi>
        </Button>
      ))}
    </div>
  )

  const page = selected && getComparisonMatch(comparison, selected)?.page

  if (selected && targets.isPending)
    return (
      <>
        {references}

        <p role="status">Checking both passages…</p>
      </>
    )

  if (selected && (targets.isError || !page))
    return (
      <div role="alert">
        Could not verify both passages.{' '}
        <Button variant="outline" onClick={() => void targets.refetch()}>
          Retry verification
        </Button>
        <Button variant="ghost" onClick={onSkip}>
          Skip question
        </Button>
      </div>
    )

  const { prompt, reveal } = comparison.entry.recall
  const answers = protectedQuestions.flatMap((question) => {
    const saved = getSavedAnswer(question)

    return saved ? [saved.entry.recall.reveal] : []
  })
  const words = comparison.matches.flatMap((pair) =>
    [pair.left, pair.right].flatMap(
      (span) => span?.text.split(' ').map((text) => ({ text })) ?? [],
    ),
  )
  const promptBlocked =
    targets.data?.promptBlocked ||
    exposesAnswer(prompt, words, [reveal, ...answers])
  const blocked =
    revealed && (targets.data?.blocked || exposesAnswer(reveal, [], answers))
  const covered = targets.data?.refs.filter(
    (ref) => blocked || !revealed || getAayahReference(ref) !== selected,
  )

  return (
    <>
      {references}

      <p dir="auto" className="wrap-anywhere">
        {promptBlocked ? instruction : prompt}
      </p>

      {page && targets.data && covered && (
        <RecallPassage
          reading={reading}
          page={page}
          edition={edition}
          reference={selected}
          concealedWords={[...covered, ...targets.data.pending]}
        />
      )}

      {blocked ? (
        <>
          <p role="status">
            This answer would reveal another question. Shared words stay
            covered.
          </p>

          <Button
            className="justify-self-start"
            ref={(button) => button?.focus()}
            onClick={onSkip}
          >
            Skip question
          </Button>
        </>
      ) : (
        children
      )}
    </>
  )
}

export function RecallCard({
  reading,
  current,
  protectedQuestions,
  mode,
  position,
  total,
  retryFlagged,
  onRate,
}: {
  readonly current: StudyQuestion
  readonly protectedQuestions: readonly StudyQuestion[]
  readonly reading: ReadingControls
  readonly mode: RecallMode
  readonly position: number
  readonly total: number
  readonly retryFlagged: boolean
  readonly onRate: (rating: Rating) => void
}) {
  const [revealed, setRevealed] = useState(false)
  const location = getRecallLocation(current, mode)
  const missingWord = mode === 'missing-word'
  const concealedWords = [current, ...protectedQuestions].flatMap(
    (question) => {
      if (!missingWord || (revealed && question.id === current.id)) return []

      const target = getRecallLocation(question, mode)

      return target?.word && target.edition === location?.edition
        ? [target.word]
        : []
    },
  )
  const saved = getSavedAnswer(current)
  const imported = saved?.entry
  const recall =
    imported?.answer === current.answer ? imported.recall : undefined
  const instruction = missingWord
    ? 'Recall the missing word.'
    : 'Recall the saved explanation.'

  const heading = (
    <h3
      className="font-semibold"
      tabIndex={-1}
      ref={revealed ? undefined : focusHeading}
    >
      Question {position} of {total}
    </h3>
  )

  const againLabel =
    imported?.type === 'sequence' ? 'Review tomorrow' : 'Try again'
  const ratings = (
    <>
      <Button
        variant="soft"
        className="flex-1"
        icon="check"
        onClick={() => onRate('recalled')}
      >
        Recalled
      </Button>

      <Button
        variant="soft"
        className="flex-1"
        icon="reset"
        onClick={() => onRate('again')}
      >
        {retryFlagged ? 'Keep flagged' : againLabel}
      </Button>
    </>
  )

  if (imported?.type === 'sequence')
    return (
      <>
        {heading}

        <SequenceStudy entry={imported}>
          <div className="flex flex-wrap gap-2">{ratings}</div>
        </SequenceStudy>
      </>
    )

  const answer = revealed ? (
    <section className="grid gap-3" aria-labelledby="study-recall-answer">
      <h4 id="study-recall-answer" tabIndex={-1} ref={focusHeading}>
        Answer
      </h4>

      <p className="wrap-anywhere font-semibold" dir="auto">
        {current.display_title ?? current.question}
      </p>

      {recall ? (
        <p dir="auto" className="wrap-anywhere">
          {recall.reveal}
        </p>
      ) : (
        <SavedAnswerText question={current} />
      )}

      {current.answer_support?.memory_cue && (
        <div>
          <p className="font-semibold">Memory cue</p>

          <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
            {current.answer_support.memory_cue}
          </p>
        </div>
      )}

      {!isQafHistory(current) && current.capture_details?.blocks && (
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
        {ratings}

        <Button
          variant="ghost"
          size="compact"
          onClick={() => setRevealed(false)}
        >
          Cover again
        </Button>
      </div>
    </section>
  ) : (
    <Button className="justify-self-start" onClick={() => setRevealed(true)}>
      Reveal answer
    </Button>
  )

  if (saved && 'matches' in saved && recall)
    return (
      <>
        {heading}

        <ComparisonPassages
          comparison={saved}
          retryFlagged={retryFlagged}
          instruction={instruction}
          passages={current.passages}
          reading={reading}
          revealed={revealed}
          protectedQuestions={protectedQuestions}
          onSkip={() => onRate('skipped')}
        >
          {answer}
        </ComparisonPassages>
      </>
    )

  return (
    <>
      {heading}

      <p dir="auto" className="wrap-anywhere">
        {saved && 'hits' in saved && exposesOccurrence(saved)
          ? instruction
          : (recall?.prompt ?? instruction)}
      </p>

      {location && (
        <RecallPassage
          reading={reading}
          page={location.page}
          edition={location.edition}
          reference={location.reference}
          concealedWords={concealedWords}
        />
      )}

      {answer}
    </>
  )
}
