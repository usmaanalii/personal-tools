import type { ComponentProps } from 'react'
import { ComparisonAnswer } from '../comparison-answer'
import {
  getSavedAnswer,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import { StudyAnswerSources, StudyQafEvidence } from '../study-answer-sources'
import { StudyVisualAnswer } from '@prototype/src/features/study/study-visual-answer'
import { isQafHistory, SavedAnswerText } from '../qaf-answer'

const revisionDateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

export function QuestionAnswer({
  detail,
  renderLocation,
  onUpdate,
}: {
  readonly detail: StudyQuestion
  readonly renderLocation: ComponentProps<
    typeof ComparisonAnswer
  >['renderLocation']
  readonly onUpdate: NonNullable<
    ComponentProps<typeof StudyAnswerSources>['onUpdate']
  >
}) {
  const imported = getSavedAnswer(detail)
  const analysis = (
    <section aria-label="Analysis" id="study-analysis" tabIndex={-1}>
      {detail.answer_support && <h3 className="font-semibold">Analysis</h3>}

      <SavedAnswerText question={detail} />
    </section>
  )

  return (
    <>
      {detail.answer_support?.quotation && (
        <section aria-label="Quotation">
          <h3 className="font-semibold">Quotation</h3>

          <blockquote
            className="mx-0 whitespace-pre-wrap wrap-anywhere"
            dir="auto"
          >
            {detail.answer_support.quotation}
          </blockquote>
        </section>
      )}

      {imported?.entry.type !== 'sequence' && analysis}

      {detail.answer_support?.memory_cue && (
        <section aria-label="Memory cue">
          <h3 className="font-semibold">Memory cue</h3>

          <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
            {detail.answer_support.memory_cue}
          </p>
        </section>
      )}

      {!isQafHistory(detail) && detail.capture_details?.blocks && (
        <StudyVisualAnswer blocks={detail.capture_details.blocks} />
      )}

      {imported && (
        <ComparisonAnswer
          key={detail.id}
          comparison={imported}
          analysis={analysis}
          renderLocation={renderLocation}
          support={detail.answer_support}
          onUpdate={onUpdate}
        />
      )}

      {!imported || detail.answer_support?.sources.length ? (
        <StudyAnswerSources
          key={`sources-${detail.id}`}
          support={detail.answer_support}
          onUpdate={onUpdate}
        />
      ) : null}

      {detail.capture_details && !imported && (
        <StudyQafEvidence works={detail.capture_details.qaf_works} />
      )}

      {Boolean(detail.archived_answers?.length) && (
        <details className="my-3">
          <summary className="min-h-11 cursor-pointer py-2">
            Superseded answers
          </summary>

          <ol aria-label="Superseded answers" className="grid gap-3">
            {detail.archived_answers?.map(({ answer, superseded_at }) => (
              <li key={superseded_at}>
                Superseded on{' '}
                <time dateTime={superseded_at}>
                  {revisionDateFormat.format(new Date(superseded_at))}
                </time>
                <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
                  {answer}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </>
  )
}
