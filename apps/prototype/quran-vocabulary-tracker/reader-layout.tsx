import { type ReactNode, type Ref, useRef } from 'react'

export function ReaderLayout({
  children,
  navigation,
  notice,
  tools,
  readingArea,
  onToggleControls,
}: {
  readonly children: ReactNode
  readonly navigation: ReactNode
  readonly notice?: ReactNode
  readonly tools?: ReactNode
  readonly readingArea?: Ref<HTMLElement>
  readonly onToggleControls: () => void
}) {
  const touchedMargin = useRef(false)

  return (
    <div className="vocabulary-reader-layout relative flex min-h-0 flex-1 flex-col overflow-clip [container-type:size] [--mushaf-available-height:max(18rem,calc(100cqh-env(safe-area-inset-top)))] [--reader-paper:#fcfdf9] [--reader-ink:#152821] [--reader-selected:#d9ed9e] sm:landscape:flex-row sm:landscape:[--reader-tools-width:clamp(14rem,29cqw,23rem)]">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-(--reader-paper) pt-[env(safe-area-inset-top)] text-(--reader-ink)">
        {notice}

        <main
          ref={readingArea}
          className="grid min-h-0 flex-1 grid-cols-1 items-center-safe justify-items-center overflow-auto overscroll-contain scroll-py-2 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] landscape:items-start [&_.mushaf-sheet]:bg-(--reader-paper) [&_.mushaf-sheet]:text-(--reader-ink) sm:landscape:[&_.mushaf-sheet]:max-w-[min(44rem,calc(100cqw-var(--reader-tools-width)-env(safe-area-inset-left)-env(safe-area-inset-right)))] known-word:bg-transparent known-word:underline known-word:underline-offset-[0.22em] pressed-word:scroll-my-2 pressed-word:rounded-[0.15rem] pressed-word:bg-(--reader-selected)! has-[dk-text]:pressed-word:mix-blend-multiply pressed-word:text-(--reader-ink) pressed-word:[-webkit-tap-highlight-color:transparent]"
          onPointerDownCapture={(event) => {
            // Touch browsers can redirect a margin tap to a nearby word.
            touchedMargin.current =
              event.pointerType === 'touch' &&
              !document
                .elementFromPoint(event.clientX, event.clientY)
                ?.closest('button, a, input')

            if (touchedMargin.current) event.stopPropagation()
          }}
          onClickCapture={(event) => {
            if (event.detail === 0 || !(event.target instanceof Element)) return
            if (
              !touchedMargin.current &&
              event.target.closest('button, a, input')
            )
              return

            event.stopPropagation()
            onToggleControls()
          }}
        >
          {children}
        </main>

        {navigation}
      </div>

      {tools && (
        <div className="max-h-[48%] flex-none overflow-auto overscroll-contain border-t border-ui-border bg-[#edf3ea] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-(--reader-ink) sm:landscape:box-border sm:landscape:w-(--reader-tools-width) sm:landscape:max-h-none sm:landscape:border-t-0 sm:landscape:border-s sm:landscape:pt-[env(safe-area-inset-top)] sm:landscape:has-[section[role=dialog]]:mb-[env(safe-area-inset-bottom)] sm:landscape:has-[section[role=dialog]]:pb-0 @max-[19rem]:[&_.reading-controls>div:last-child]:flex-wrap @max-[19rem]:[&_.reading-controls>div:last-child]:px-0 reader-open:absolute reader-open:inset-x-0 reader-open:top-0 reader-open:z-2 reader-open:box-border reader-open:w-full reader-open:max-h-[48%] reader-open:pt-[env(safe-area-inset-top)] reader-open:border-b">
          {tools}
        </div>
      )}
    </div>
  )
}
