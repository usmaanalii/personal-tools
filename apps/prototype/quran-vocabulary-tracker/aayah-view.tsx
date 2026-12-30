import { useWordDescriptions } from '../src/features/mushaf/use-word-descriptions'
import { Button } from '@scratch-pages/ui'
import { useEffect, useId, useLayoutEffect, useState } from 'react'
import type {
  MushafPageProps,
  WordReference,
} from '../src/features/mushaf/mushaf-page'
import type { MushafPageAssets } from '../src/features/mushaf/mushaf-source'

type AayahLine = Extract<MushafPageAssets['lines'][number], { type: 'ayah' }>
export type Word = AayahLine['tokens'][number]

type AayahViewProps = Pick<
  MushafPageProps,
  | 'onWordActivate'
  | 'onWordElement'
  | 'knownWords'
  | 'practiceWords'
  | 'showKnownHighlights'
> & {
  readonly words: readonly Word[]
  readonly selected?: WordReference | undefined
  readonly aayah?: string | undefined
}

export function AayahView({
  words,
  selected,
  aayah,
  knownWords,
  practiceWords,
  showKnownHighlights,
  onWordActivate,
  onWordElement,
}: AayahViewProps) {
  const helpId = useId()
  const { descriptions, getWordProps } = useWordDescriptions(
    knownWords,
    practiceWords,
  )
  const aayahs = new Map<string, readonly Word[]>()

  for (const word of words) {
    if (!word.ref) continue

    const reference = word.ref.slice(0, word.ref.lastIndexOf(':'))
    aayahs.set(reference, [...(aayahs.get(reference) ?? []), word])
  }

  return (
    <div className="mx-auto w-full max-w-xl px-3 py-4">
      <p id={helpId} className="sr-only">
        Use the up and down arrow keys to move between words. Press Enter to
        look up a word.
      </p>

      {descriptions}

      {Array.from(aayahs).map(([reference, tokens]) => (
        <section
          key={reference}
          aria-label={`Aayah ${reference}`}
          aria-describedby={helpId}
          className="mb-4"
        >
          <h2 className="m-0 border-b border-ui-border pb-2 text-base font-semibold">
            Aayah <bdi>{reference}</bdi>
            {reference === aayah && (
              <span className="sr-only">, search result</span>
            )}
          </h2>

          <ol
            className="m-0 list-none divide-y divide-ui-border p-0"
            onKeyDown={(event) => {
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

              const direction = event.key === 'ArrowDown' ? 1 : -1
              const buttons = Array.from(
                event.currentTarget.querySelectorAll('button'),
              )
              const index =
                event.target instanceof HTMLButtonElement
                  ? buttons.indexOf(event.target)
                  : -1
              const next = index >= 0 ? buttons[index + direction] : undefined
              if (!next) return

              event.preventDefault()
              next.focus()
            }}
          >
            {tokens.map(
              ({ ref, text }) =>
                ref && (
                  <li key={ref}>
                    <Button
                      ref={(element) => onWordElement?.(ref, element)}
                      lang="ar"
                      dir="rtl"
                      variant="ghost"
                      aria-pressed={selected === ref}
                      {...getWordProps(ref)}
                      className="min-h-12 w-full justify-start rounded-none text-2xl leading-relaxed data-[known=true]:bg-ui-primary/15"
                      data-known={
                        showKnownHighlights &&
                        knownWords?.has(ref) &&
                        selected !== ref
                      }
                      onClick={(event) =>
                        onWordActivate?.({
                          ref,
                          text,
                          trigger: event.currentTarget,
                          keyboard: event.detail === 0,
                        })
                      }
                    >
                      {text}
                    </Button>
                  </li>
                ),
            )}
          </ol>
        </section>
      ))}
    </div>
  )
}

export function AayahPage({
  page,
  getWords,
  onWords,
  ...view
}: Omit<AayahViewProps, 'words'> & {
  readonly page: number
  readonly onWords: (words: readonly Word[] | undefined) => void
  readonly getWords: (
    page: number,
    options: RequestInit & { signal: AbortSignal },
  ) => Promise<readonly Word[]>
}) {
  const [state, setState] = useState<
    | { readonly kind: 'loading' | 'failed' }
    | { readonly kind: 'ready'; readonly words: readonly Word[] }
  >({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    void getWords(page, {
      signal: controller.signal,
      cache: attempt > 0 ? 'reload' : 'default',
    }).then(
      (words) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', words })
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: 'failed' })
      },
    )

    return () => {
      controller.abort()
    }
  }, [attempt, getWords, page])

  useLayoutEffect(() => {
    if (state.kind === 'failed') onWords(undefined)
    if (state.kind === 'ready') onWords(state.words)
  }, [state, onWords])

  if (state.kind === 'ready') return <AayahView {...view} words={state.words} />

  return (
    <div className="p-4">
      {state.kind === 'loading' ? (
        <p role="status">Loading aayahs…</p>
      ) : (
        <>
          <p role="alert">Could not load aayahs on page {page}.</p>

          <Button
            icon="retry"
            size="compact"
            variant="ghost"
            onClick={() => {
              setState({ kind: 'loading' })
              setAttempt((previous) => previous + 1)
            }}
          >
            Retry
          </Button>
        </>
      )}
    </div>
  )
}
