import { Button } from '@scratch-pages/ui'
import { useState } from 'react'
import { MushafPage } from '../../src/features/mushaf/mushaf-page'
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
import { exposesOccurrence } from '../mushaf/recall-targets'
import { getRecallLocation } from './recall-location'
import { SequenceStudy } from '../sequence-study'
import type { Rating, RecallMode } from './session-storage'

function RecallPassage({
  reading,
  page,
  edition,
  reference,
  concealedWord,
}: {
  readonly page: number
  readonly reading: ReadingControls
  readonly edition: StudyQuestion['edition']
  readonly reference: string | undefined
  readonly concealedWord: StudyQuestion['word'] | undefined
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
        concealedWords={concealedWord ? [concealedWord] : undefined}
      />
    </div>
  )
}

export function RecallCard({
  reading,
  current,
  mode,
  position,
  total,
  onRate,
}: {
  readonly current: StudyQuestion
  readonly reading: ReadingControls
  readonly mode: RecallMode
  readonly position: number
  readonly total: number
  readonly onRate: (rating: Rating) => void
}) {
  const [revealed, setRevealed] = useState(false)
  const location = getRecallLocation(current, mode)
  const missingWord = mode === 'missing-word'
  const saved = getSavedAnswer(current)
  const imported = saved?.entry
  const recall =
    imported?.answer === current.answer ? imported.recall : undefined
  const instruction = missingWord
    ? 'Recall the missing word.'
    : 'Recall the saved explanation.'

  const heading = (
    <h3 className="font-semibold" tabIndex={-1} ref={focusHeading}>
      Question {position} of {total}
    </h3>
  )

  if (imported?.type === 'sequence')
    return (
      <>
        {heading}

        <SequenceStudy key={current.id} entry={imported} onRate={onRate} />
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
