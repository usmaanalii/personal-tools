import type {
  SavedComparison,
  SavedAnswer,
} from '../src/features/study/qaf-comparison'
import type { StudyQuestion } from '../src/features/study/study-question-client'
import { Button } from '@scratch-pages/ui'
import { OccurrenceList } from './occurrence-list'
import { SequenceStudy } from './sequence-study'
import { type ComponentProps, type ReactNode, type Ref, useState } from 'react'
import {
  type StudyAnswerSources,
  StudyQafEvidence,
} from './study-answer-sources'
import { describeStudyLocation } from '../src/features/study/study-passages'
import type { StudyPassage } from '../src/features/study/study-passages'
import type { WordReference } from '../src/features/mushaf/mushaf-source'

const disclosure = 'min-h-11 cursor-pointer py-2 font-semibold'

type Detail = SavedComparison['entry']['details'][number]

export function isDisputed({ title }: Detail) {
  return /^(corrections?|uncertainty|disputed?|unresolved|تصحيح|استدراك|تحفظ)(?:\s|[:：]|$)/iu.test(
    title.trim(),
  )
}

function isQualification(detail: Detail) {
  return (
    isDisputed(detail) ||
    /^(qualifications?|scope|caveat|تنبيه|تقييد|قيد|نطاق)(?:\s|[:：]|$)/iu.test(
      detail.title.trim(),
    )
  )
}

function DetailText({ detail }: { readonly detail: Detail }) {
  return (
    <>
      <p dir="auto" className="whitespace-pre-wrap">
        {detail.text}
      </p>

      {detail.sourceNumbers.map((number) => (
        <p key={number}>Source {number}</p>
      ))}
    </>
  )
}

export function ComparisonPreview({
  comparison,
  heading,
}: {
  readonly comparison: SavedAnswer
  readonly heading: Ref<HTMLHeadingElement>
}) {
  return (
    <div className="min-w-0 space-y-3 wrap-anywhere">
      <h3
        dir="auto"
        ref={heading}
        tabIndex={-1}
        className="m-0 text-lg font-semibold"
      >
        {comparison.entry.question}
      </h3>

      {comparison.entry.type !== 'sequence' && (
        <details>
          <summary className={disclosure}>Full answer</summary>

          <p dir="auto">{comparison.entry.answer}</p>
        </details>
      )}

      <ComparisonAnswer comparison={comparison} />
    </div>
  )
}

export function ComparisonAnswer({
  comparison,
  initialReference,
  analysis,
  renderLocation,
  reader,
  support,
  onUpdate,
}: {
  readonly comparison: SavedAnswer
  readonly initialReference?: string
  readonly analysis?: ReactNode
  readonly support?: ComponentProps<typeof StudyAnswerSources>['support']
  readonly renderLocation?:
    | ((target: WordReference | StudyPassage) => ReactNode)
    | undefined
  readonly reader?: {
    readonly answer: StudyQuestion['answer']
    readonly renderExcerpts: (
      pair: SavedComparison['matches'][number],
    ) => ReactNode
  }
  readonly onUpdate?: ComponentProps<typeof StudyAnswerSources>['onUpdate']
}) {
  const { entry, original } = comparison
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle')
  const checked = support?.checked_comparison_sources ?? []
  const memoryCue = reader && support?.memory_cue
  const showRecall = !reader || reader.answer === entry.answer

  async function toggleSource(number: number) {
    if (!onUpdate || status === 'saving') return

    setStatus('saving')

    try {
      await onUpdate({
        ...(support ?? { quotation: '', memory_cue: '', sources: [] }),
        checked_comparison_sources: checked.includes(number)
          ? checked.filter((value) => value !== number)
          : [...checked, number],
      })
      setStatus('idle')
    } catch {
      setStatus('failed')
    }
  }

  function excerpts() {
    if ('hits' in comparison)
      return [
        <OccurrenceList
          key="hits"
          saved={comparison}
          initialReference={initialReference}
          renderLocation={renderLocation}
        />,
      ]

    if (!('matches' in comparison || 'spans' in comparison)) return []

    return 'spans' in comparison
      ? comparison.spans.map((span) => (
          <div key={span.start}>
            <h3 className="font-semibold capitalize">
              {
                {
                  wording: 'Wording',
                  commentary: 'Commentary',
                  mnemonic: 'Mnemonic',
                }[comparison.entry.data.basis]
              }
            </h3>

            <bdi dir="ltr">
              {comparison.entry.data.ref} ·{' '}
              {describeStudyLocation({
                page: span.page,
                occurrence: Number(span.start.split(':')[2]),
              })}
            </bdi>

            <p lang="ar" dir="rtl" className="text-xl leading-loose">
              {span.text}
            </p>
          </div>
        ))
      : comparison.matches.map((pair, index) => (
          <div
            key={JSON.stringify(comparison.entry.data.differences[index])}
            className={
              reader ? 'space-y-1' : 'border-s-2 border-ui-border ps-3'
            }
          >
            <h3
              dir="auto"
              className={reader ? 'm-0 font-semibold' : 'font-semibold'}
            >
              {comparison.entry.data.differences[index]?.label}
            </h3>

            {reader
              ? reader.renderExcerpts(pair)
              : (['left', 'right'] as const).map((side) => (
                  <div key={side} className="py-1">
                    <div className="flex flex-wrap gap-x-2 text-sm">
                      <bdi dir="ltr">{comparison.entry.data[side]}</bdi>

                      {pair[side] && (
                        <span>
                          {describeStudyLocation({
                            page: pair[side].page,
                            occurrence: Number(pair[side].start.split(':')[2]),
                          })}
                        </span>
                      )}
                    </div>

                    {pair[side] ? (
                      <p lang="ar" dir="rtl" className="text-xl leading-loose">
                        {pair[side].text}
                      </p>
                    ) : (
                      <p>Absent</p>
                    )}
                  </div>
                ))}
          </div>
        ))
  }

  const [first, ...remaining] = excerpts()

  const content = (
    <>
      {entry.details.filter(isQualification).map((detail) => (
        <div
          key={JSON.stringify(detail)}
          className="border-s-2 border-ui-primary ps-3"
        >
          <h3 dir="auto" className="font-semibold">
            {detail.title}
          </h3>

          <DetailText detail={detail} />
        </div>
      ))}

      {first}

      {remaining.length > 0 && (
        <details className="space-y-2">
          <summary className={disclosure}>
            {'spans' in comparison ? 'Other occurrences' : 'More differences'}
          </summary>

          {remaining}
        </details>
      )}

      {(memoryCue || showRecall) && (
        <details>
          <summary className={disclosure}>
            {reader ? 'Memory aid' : 'Recall prompt and answer'}
          </summary>

          {memoryCue && <p dir="auto">{memoryCue}</p>}

          {showRecall && <p dir="auto">{entry.recall.prompt}</p>}

          {showRecall && <p dir="auto">{entry.recall.reveal}</p>}
        </details>
      )}

      {entry.details
        .filter((detail) => !isQualification(detail))
        .map((detail) => (
          <details key={JSON.stringify(detail)}>
            <summary dir="auto" className={disclosure}>
              {detail.title}
            </summary>

            <DetailText detail={detail} />
          </details>
        ))}

      <details>
        <summary className={disclosure}>Sources and works</summary>

        <ol className="list-decimal ps-5">
          {entry.sources.map((source, index) => (
            <li key={JSON.stringify(source)}>
              <p id={`comparison-source-${index}`} dir="auto">
                {source.label} · {source.locator}
              </p>

              <p>
                {checked.includes(index + 1)
                  ? 'Checked by you'
                  : 'Supplied citation · Unchecked'}
              </p>

              {onUpdate && (
                <Button
                  variant="outline"
                  aria-describedby={`comparison-source-${index}`}
                  aria-pressed={checked.includes(index + 1)}
                  disabled={status === 'saving'}
                  onClick={() => void toggleSource(index + 1)}
                >
                  I checked this source
                </Button>
              )}
            </li>
          ))}
        </ol>

        {status === 'failed' && (
          <p role="alert">Could not update source checks. Try again.</p>
        )}

        <StudyQafEvidence works={entry.qafWorks} />
      </details>

      <details>
        <summary className={disclosure}>Original response</summary>

        <pre className="whitespace-pre-wrap wrap-anywhere">{original}</pre>
      </details>
    </>
  )

  return (
    <section
      aria-label={
        {
          occurrences: 'Occurrences',
          sequence: 'Sequence',
          comparison: 'Comparison',
          explanation: 'Explanation',
        }[entry.type]
      }
      className="min-w-0 space-y-2 wrap-anywhere"
    >
      {entry.type === 'sequence' ? (
        <SequenceStudy entry={entry} renderLocation={renderLocation}>
          {analysis ?? <p dir="auto">{entry.answer}</p>}

          {content}
        </SequenceStudy>
      ) : (
        content
      )}
    </section>
  )
}
