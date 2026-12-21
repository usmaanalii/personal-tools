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
  type Ref,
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
  readonly onFind?: () => void
  readonly findButtonRef?: Ref<HTMLButtonElement>
  readonly onOpenChange: (open: boolean) => void
  readonly onOpenAutoFocus?: ComponentProps<
    typeof DialogContent
  >['onOpenAutoFocus']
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
  onFind,
  findButtonRef,
  onOpenChange,
  onOpenAutoFocus,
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
        overlayClassName="bg-black/20!"
        className="flex max-h-dvh! flex-col overflow-hidden! pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] portrait:top-auto! portrait:my-0! portrait:max-h-[50dvh]! portrait:w-full! portrait:max-w-lg portrait:rounded-b-none max-md:landscape:m-0! max-md:landscape:h-dvh! max-md:landscape:w-full! max-md:landscape:rounded-none! max-md:landscape:border-0! md:landscape:start-auto! md:landscape:w-96! md:landscape:rounded-e-none"
        onOpenAutoFocus={onOpenAutoFocus}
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
          <div className="grid gap-1">
            <DialogTitle
              ref={dialogHeading}
              tabIndex={-1}
              className="m-0 text-base"
            >
              Word details
            </DialogTitle>
            {selected && !loadingWord && (
              <p className="m-0 text-sm text-ui-muted">
                Surah {selected.ref.split(':')[0]}, aayah{' '}
                {selected.ref.split(':')[1]}
              </p>
            )}
          </div>
          <DialogClose asChild>
            <Button variant="outline" size="compact">
              Close word details
            </Button>
          </DialogClose>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain py-3">
          {loadingWord ? (
            <p role="status">Loading word…</p>
          ) : (
            selected && (
              <>
                <p
                  lang="ar"
                  dir="rtl"
                  className="m-0 text-start text-4xl leading-relaxed"
                >
                  {selected.text}
                </p>
                <p
                  className="m-0 wrap-anywhere text-lg font-semibold"
                  role="status"
                >
                  {meaning}
                </p>
                <p className="m-0 text-sm text-ui-muted">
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
                <div className="flex flex-wrap items-end gap-2 pt-1">
                  <div ref={learningActions} className="empty:hidden">
                    {learning}
                  </div>
                  {onFind && (
                    <Button
                      ref={findButtonRef}
                      variant="outline"
                      onClick={onFind}
                    >
                      Search Quran
                    </Button>
                  )}
                </div>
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
          className="flex shrink-0 justify-between gap-4 border-t border-ui-border pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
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
