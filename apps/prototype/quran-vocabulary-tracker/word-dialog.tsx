import { Button, IconButton } from '@scratch-pages/ui'
import {
  type ReactNode,
  type ComponentProps,
  useId,
  useLayoutEffect,
  useRef,
} from 'react'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { WordFacts } from './word-facts'

type WordDialogProps = {
  readonly selected: Pick<MushafWordActivation, 'ref' | 'text'> | null
  readonly meaning: string
  readonly wordLabel?: ReactNode
  readonly learning?: ReactNode
  readonly learningLookupFailed?: boolean
  readonly learningUnverified?: boolean
  readonly learningRemovalChanged?: boolean
  readonly onRetryLearning?: () => void
  readonly loadGrammar?: ComponentProps<typeof WordFacts>['loadGrammar']
  readonly navigationError: string | null
  readonly loadingWord: boolean
  readonly onFind?: () => void
  readonly onDismiss: () => void
  readonly focusSearchOnOpen?: boolean
  readonly onPrevious: () => void
  readonly onNext: () => void
  readonly onRetryMeaning: () => void
}

export function WordDialog({
  selected,
  meaning,
  wordLabel,
  learning,
  learningLookupFailed,
  learningUnverified,
  learningRemovalChanged,
  onRetryLearning,
  loadGrammar,
  navigationError,
  loadingWord,
  onFind,
  onDismiss,
  focusSearchOnOpen,
  onPrevious,
  onNext,
  onRetryMeaning,
}: WordDialogProps) {
  const titleId = useId()
  const isOpen = selected !== null
  const panel = useRef<HTMLElement>(null)
  const previousButton = useRef<HTMLButtonElement | null>(null)
  const nextButton = useRef<HTMLButtonElement | null>(null)
  const dialogHeading = useRef<HTMLHeadingElement>(null)
  const learningActions = useRef<HTMLFieldSetElement>(null)
  const retryKnownWordsButton = useRef<HTMLButtonElement>(null)
  const focusedLearningControl = useRef<HTMLButtonElement>(null)
  const pendingMove = useRef<{
    direction: -1 | 1
    ref: NonNullable<WordDialogProps['selected']>['ref']
  } | null>(null)

  useLayoutEffect(() => {
    const move = pendingMove.current
    if (navigationError) pendingMove.current = null
    if (
      !move ||
      !selected ||
      loadingWord ||
      selected.ref === move.ref ||
      navigationError
    )
      return

    pendingMove.current = null
    const source =
      move.direction === -1 ? previousButton.current : nextButton.current
    const target =
      move.direction === -1 ? nextButton.current : previousButton.current
    const reachedEnd =
      move.direction === -1
        ? selected.ref === '1:1:1'
        : selected.ref === '114:6:3'

    if (
      reachedEnd &&
      (document.activeElement === source ||
        document.activeElement === document.body)
    )
      target?.focus()
  }, [loadingWord, navigationError, selected])

  useLayoutEffect(() => {
    const control = focusedLearningControl.current

    if (!selected || !control || control.isConnected) return

    focusedLearningControl.current = null
    const nextTarget =
      learningActions.current?.querySelector('button') ?? dialogHeading.current

    nextTarget?.focus()
  })

  useLayoutEffect(() => {
    if (!isOpen) return

    const target = focusSearchOnOpen
      ? panel.current?.querySelector('[data-word-search]')
      : dialogHeading.current

    if (target instanceof HTMLElement) target.focus({ preventScroll: true })
  }, [focusSearchOnOpen, isOpen])

  if (!selected) return null

  const [surah, aayah, position] = selected.ref.split(':')

  return (
    <section
      ref={panel}
      role="dialog"
      aria-labelledby={titleId}
      className="px-4 py-3"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return

        event.preventDefault()
        onDismiss()
      }}
      onFocusCapture={(event) => {
        const button = event.target

        focusedLearningControl.current =
          button instanceof HTMLButtonElement &&
          (button === retryKnownWordsButton.current ||
            learningActions.current?.contains(button))
            ? button
            : null
      }}
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 pb-2">
        <h2
          id={titleId}
          ref={dialogHeading}
          tabIndex={-1}
          className="m-0 mr-auto text-base font-semibold"
        >
          Word meaning
        </h2>

        <div className="ml-auto flex items-center gap-1">
          {onFind && (
            <IconButton
              icon="search"
              label="Search Quran"
              data-word-search=""
              onClick={onFind}
            />
          )}

          <IconButton
            icon="close"
            label="Close word details"
            onClick={onDismiss}
          />
        </div>
      </header>

      <div className="flex flex-col gap-2 pb-3">
        {loadingWord ? (
          <p role="status">Loading word…</p>
        ) : (
          selected && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-2">
                {wordLabel ?? (
                  <p className="m-0 rounded-sm bg-[#d9ed9e] px-2 py-1 text-xs font-semibold text-[#152821]">
                    <span>
                      Surah {surah}, aayah {aayah}
                    </span>

                    {' · '}

                    <span>Word {position}</span>
                  </p>
                )}

                <p
                  lang="ar"
                  dir="rtl"
                  className="m-0 ml-auto text-right text-3xl leading-normal"
                >
                  {selected.text}
                </p>
              </div>

              <p
                className="m-0 wrap-anywhere text-xl font-semibold"
                role="status"
              >
                {meaning}
              </p>

              {navigationError && <p role="alert">{navigationError}</p>}

              {meaning === 'Unable to load meaning' && (
                <Button
                  icon="retry"
                  size="compact"
                  variant="ghost"
                  onClick={onRetryMeaning}
                >
                  Retry meaning
                </Button>
              )}

              <fieldset
                ref={learningActions}
                aria-label="Word actions"
                className="m-0 flex min-w-0 flex-wrap items-start gap-2 border-0 p-0 pt-1 empty:hidden"
              >
                {learning}

                {learningUnverified && (
                  <p className="m-0 text-sm text-ui-muted">
                    Word identity cannot be verified.
                  </p>
                )}
              </fieldset>

              <WordFacts
                key={selected.ref}
                word={selected}
                loadGrammar={loadGrammar}
              />

              {learningRemovalChanged && (
                <p role="alert">
                  This word changed. The removal can no longer be undone.
                </p>
              )}

              {learningLookupFailed && (
                <>
                  <p role="alert">Could not load known words.</p>

                  <Button
                    icon="retry"
                    size="compact"
                    ref={retryKnownWordsButton}
                    variant="ghost"
                    onClick={onRetryLearning}
                  >
                    Retry known words
                  </Button>
                </>
              )}
            </>
          )
        )}
      </div>

      <nav
        aria-label="Word navigation"
        className="flex flex-wrap justify-between gap-2 border-t border-ui-border pt-2"
      >
        <IconButton
          icon="previous"
          label="Next word"
          ref={nextButton}
          disabled={!loadingWord && selected?.ref === '114:6:3'}
          aria-disabled={loadingWord || undefined}
          onClick={() => {
            if (loadingWord || !selected) return
            if (document.activeElement === nextButton.current)
              pendingMove.current = { direction: 1, ref: selected.ref }
            onNext()
          }}
        />

        <IconButton
          icon="next"
          label="Previous word"
          ref={previousButton}
          disabled={!loadingWord && selected?.ref === '1:1:1'}
          aria-disabled={loadingWord || undefined}
          onClick={() => {
            if (loadingWord || !selected) return
            if (document.activeElement === previousButton.current)
              pendingMove.current = { direction: -1, ref: selected.ref }
            onPrevious()
          }}
        />
      </nav>
    </section>
  )
}
