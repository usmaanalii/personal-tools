import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
} from '@scratch-pages/ui'
import {
  type ComponentProps,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from 'react'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'

type WordDialogProps = {
  readonly selected: Pick<MushafWordActivation, 'ref' | 'text'> | null
  readonly meaning: string
  readonly learning?: ReactNode
  readonly learningLookupFailed?: boolean
  readonly learningRemovalChanged?: boolean
  readonly onRetryLearning?: () => void
  readonly navigationError: string | null
  readonly loadingWord: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly onCloseAutoFocus: ComponentProps<
    typeof DialogContent
  >['onCloseAutoFocus']
  readonly onPrevious: () => void
  readonly onNext: () => void
  readonly onRetryMeaning: () => void
}

export function WordDialog({
  selected,
  meaning,
  learning,
  learningLookupFailed,
  learningRemovalChanged,
  onRetryLearning,
  navigationError,
  loadingWord,
  onOpenChange,
  onCloseAutoFocus,
  onPrevious,
  onNext,
  onRetryMeaning,
}: WordDialogProps) {
  const previousButton = useRef<HTMLButtonElement | null>(null)
  const nextButton = useRef<HTMLButtonElement | null>(null)
  const dialogHeading = useRef<HTMLHeadingElement>(null)
  const learningActions = useRef<HTMLDivElement>(null)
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

  return (
    <DialogRoot open={selected !== null} onOpenChange={onOpenChange}>
      <DialogContent
        className="!m-0 !h-dvh !max-h-none !w-full !rounded-none !border-0 !overflow-hidden flex flex-col pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]"
        onCloseAutoFocus={onCloseAutoFocus}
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
        <header className="flex shrink-0 items-center justify-between gap-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <DialogTitle ref={dialogHeading} tabIndex={-1} className="m-0">
            Word details
          </DialogTitle>
          <DialogClose asChild>
            <Button variant="outline" size="compact">
              Close word details
            </Button>
          </DialogClose>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto py-4 text-center">
          {loadingWord ? (
            <p role="status">Loading word…</p>
          ) : (
            selected && (
              <>
                <p>
                  Surah {selected.ref.split(':')[0]}, aayah{' '}
                  {selected.ref.split(':')[1]}
                </p>
                <p
                  lang="ar"
                  dir="rtl"
                  className="text-5xl leading-relaxed landscape:my-2"
                >
                  {selected.text}
                </p>
                <p className="text-xl" role="status">
                  {meaning}
                </p>
                <p className="text-sm text-ui-muted">
                  <a
                    className="text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
                    href="https://qul.tarteel.ai/resources/translation/english-word-by-word-translation?tab=licence"
                  >
                    English Word by Word Translation, via QUL
                  </a>
                </p>
                {navigationError && <p role="alert">{navigationError}</p>}
                {meaning === 'Unable to load meaning' && (
                  <Button onClick={onRetryMeaning}>Retry meaning</Button>
                )}
                <div ref={learningActions}>{learning}</div>
                {learningRemovalChanged && (
                  <p role="alert">
                    This word changed. The removal can no longer be undone.
                  </p>
                )}
                {learningLookupFailed && (
                  <>
                    <p role="alert">Could not load known words.</p>
                    <Button
                      ref={retryKnownWordsButton}
                      variant="outline"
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
          className="flex shrink-0 justify-between gap-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <Button
            ref={previousButton}
            disabled={!loadingWord && selected?.ref === '1:1:1'}
            aria-disabled={loadingWord || undefined}
            onClick={() => {
              if (loadingWord || !selected) return
              if (document.activeElement === previousButton.current)
                pendingMove.current = { direction: -1, ref: selected.ref }
              onPrevious()
            }}
          >
            Previous word
          </Button>
          <Button
            ref={nextButton}
            disabled={!loadingWord && selected?.ref === '114:6:3'}
            aria-disabled={loadingWord || undefined}
            onClick={() => {
              if (loadingWord || !selected) return
              if (document.activeElement === nextButton.current)
                pendingMove.current = { direction: 1, ref: selected.ref }
              onNext()
            }}
          >
            Next word
          </Button>
        </nav>
      </DialogContent>
    </DialogRoot>
  )
}
