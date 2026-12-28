import type { SavedComparison } from '../src/features/study/qaf-comparison'
import { Button } from '@scratch-pages/ui'
import { type ComponentProps, type Ref, useState } from 'react'
import {
  type StudyAnswerSources,
  StudyQafEvidence,
} from './study-answer-sources'
import { describeStudyLocation } from '../src/features/study/study-passages'

const disclosure = 'min-h-11 cursor-pointer py-2 font-semibold'

export function ComparisonPreview({
  comparison,
  heading,
}: {
  readonly comparison: SavedComparison
  readonly heading: Ref<HTMLHeadingElement>
}) {
  return (
    <div className="min-w-0 space-y-3 wrap-anywhere">
      <h3 dir="auto" ref={heading} tabIndex={-1} className="font-semibold">
        {comparison.entry.question}
      </h3>

      <p dir="auto">{comparison.entry.answer}</p>

      <ComparisonAnswer comparison={comparison} />
    </div>
  )
}

export function ComparisonAnswer({
  comparison,
  support,
  onUpdate,
}: {
  readonly comparison: SavedComparison
  readonly support?: ComponentProps<typeof StudyAnswerSources>['support']
  readonly onUpdate?: ComponentProps<typeof StudyAnswerSources>['onUpdate']
}) {
  const { entry, matches, original } = comparison
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle')
  const checked = support?.checked_comparison_sources ?? []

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

  const [first, ...remaining] = matches.map((pair, index) => (
    <div
      key={JSON.stringify(entry.data.differences[index])}
      className="border-s-2 border-ui-border ps-3"
    >
      <h3 dir="auto" className="font-semibold">
        {entry.data.differences[index]?.label}
      </h3>

      {(['left', 'right'] as const).map((side) => (
        <div key={side} className="py-1">
          <div className="flex flex-wrap gap-x-2 text-sm">
            <bdi dir="ltr">{entry.data[side]}</bdi>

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

  return (
    <section
      aria-label="Comparison"
      className="min-w-0 space-y-2 wrap-anywhere"
    >
      {first}

      {remaining.length > 0 && (
        <details className="space-y-2">
          <summary className={disclosure}>More differences</summary>

          {remaining}
        </details>
      )}

      <details>
        <summary className={disclosure}>Recall prompt and answer</summary>

        <p dir="auto">{entry.recall.prompt}</p>

        <p dir="auto">{entry.recall.reveal}</p>
      </details>

      {entry.details.map((detail) => (
        <details key={JSON.stringify(detail)}>
          <summary dir="auto" className={disclosure}>
            {detail.title}
          </summary>

          <p className="whitespace-pre-wrap" dir="auto">
            {detail.text}
          </p>

          {detail.sourceNumbers.map((number) => (
            <p key={number}>Source {number}</p>
          ))}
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
    </section>
  )
}
