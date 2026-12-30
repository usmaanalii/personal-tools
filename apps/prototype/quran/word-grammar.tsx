import { useEffect, useRef, useState } from 'react'
import { Button, Skeleton } from '@scratch-pages/ui'
import {
  occurrenceKey,
  type QuranWord,
  type WordGrammar as GrammarOutcome,
} from '@scratch-pages/api-contracts/quran-reading'
import type { RetryGrammar } from './use-reader'
import { EntryHeading, arabicStyle } from './entry-choice'

type GrammarAnalysis = Pick<
  Extract<GrammarOutcome, { status: 'available' }>,
  'segments'
>
type GrammarState =
  | { readonly status: 'loading' | 'failed' }
  | { readonly status: 'ready'; readonly analysis: GrammarAnalysis | null }

function receivedState(grammar: GrammarOutcome | undefined): GrammarState {
  if (grammar?.status === 'available')
    return { status: 'ready', analysis: grammar }
  if (grammar?.status === 'temporarily_unavailable') return { status: 'failed' }
  return { status: 'ready', analysis: null }
}

function SegmentDetails({
  segment,
}: {
  readonly segment: GrammarAnalysis['segments'][number]
}) {
  const { kind, arabic, partOfSpeech, lemma, root } = segment
  const role = kind.charAt(0).toUpperCase() + kind.slice(1)
  const features = segment.features.filter(
    (feature) => feature !== `${partOfSpeech} ${kind}`,
  )
  const forms = [
    { label: 'Root', value: root, missing: 'No root assigned by the corpus.' },
    { label: 'Lemma', value: lemma, missing: 'Lemma not supplied.' },
  ]

  return (
    <>
      <EntryHeading title={`${role} · ${partOfSpeech}`} word={arabic} />

      {features.length > 0 && (
        <ul className="-mt-3 mb-4 flex list-none flex-wrap gap-x-2 p-0 text-sm text-ui-muted [&>li+li]:before:me-2 [&>li+li]:before:content-['·']">
          {features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      )}

      {(kind === 'stem' || root || lemma) && (
        <dl className="mt-0 mb-3 flex flex-wrap gap-x-6 text-sm text-ui-muted">
          {forms.map(({ label, value, missing }) => (
            <div key={label} className="flex items-baseline gap-2">
              <dt>{label}</dt>

              <dd className="m-0">
                {value ? (
                  <bdi
                    className={`${arabicStyle} text-ui-foreground`}
                    lang="ar"
                    dir="rtl"
                    translate="no"
                  >
                    {value}
                  </bdi>
                ) : (
                  missing
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

export function WordGrammar({
  word,
  onRetryGrammar,
}: {
  readonly word: QuranWord
  readonly onRetryGrammar: RetryGrammar
}) {
  const [retry, setRetry] = useState<'loading' | 'failed' | null>(null)
  const analysis = useRef<HTMLElement>(null)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const current = retry ? { status: retry } : receivedState(word.grammar)
  async function load(trigger?: HTMLButtonElement) {
    if (current.status === 'loading') return
    const controller = new AbortController()
    pending.current = controller
    setRetry('loading')
    try {
      const outcome = await onRetryGrammar(word, controller.signal)
      if (controller.signal.aborted) return
      if (outcome === 'failed') {
        setRetry('failed')
        return
      }
      setRetry(null)
      if (trigger === document.activeElement) analysis.current?.focus()
    } catch {
      if (!controller.signal.aborted) setRetry('failed')
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }
  return (
    <div className="my-5 text-base leading-relaxed wrap-anywhere">
      {current.status === 'loading' && (
        <p role="status" className="sr-only">
          Loading grammar…
        </p>
      )}

      <section
        ref={analysis}
        aria-label="Grammar analysis"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard readers need a focus target to scroll the analysis region.
        tabIndex={0}
        aria-busy={current.status === 'loading'}
      >
        {current.status === 'loading' && (
          <div aria-hidden="true" className="my-4 space-y-3">
            <Skeleton className="h-5 w-1/2" />

            <Skeleton className="ml-auto h-8 w-1/3" />

            <Skeleton className="h-4 w-full" />

            <Skeleton className="h-4 w-3/4" />
          </div>
        )}

        {current.status === 'failed' && (
          <p role="status">Analysis temporarily unavailable.</p>
        )}

        {(current.status === 'failed' || current.status === 'loading') && (
          <Button
            icon="retry"
            size="compact"
            variant="ghost"
            className="aria-disabled:cursor-default aria-disabled:opacity-60"
            aria-disabled={current.status === 'loading'}
            onClick={(event) => void load(event.currentTarget)}
          >
            Retry grammar
          </Button>
        )}

        {current.status === 'ready' && !current.analysis && (
          <p role="status">Analysis unavailable.</p>
        )}

        {current.status === 'ready' && current.analysis && (
          <ol className="-mt-5 mb-0 list-none divide-y divide-ui-border p-0">
            {current.analysis.segments.map((segment, index) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: Corpus segments have immutable order within a word occurrence; their ordinal is their identity.
                key={`${occurrenceKey(word)}:${index + 1}`}
                className="flow-root"
              >
                <SegmentDetails segment={segment} />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
