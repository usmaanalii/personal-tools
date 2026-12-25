import { Button } from '@scratch-pages/ui'
import type { ComponentProps, Ref } from 'react'
import { pageCount } from '../src/features/mushaf/mushaf-page'
import { PageJump } from './page-jump'

type ReaderNavigationProps = {
  readonly page: number
  readonly onPageChange: (page: number) => void
  readonly controlsOpen: boolean
  readonly onToggleControls: ComponentProps<typeof Button>['onClick']
  readonly controlsToggle?: Ref<HTMLButtonElement>
  readonly navigationRef?: Ref<HTMLElement>
}

export function ReaderNavigation({
  page,
  onPageChange,
  controlsOpen,
  onToggleControls,
  controlsToggle,
  navigationRef,
}: ReaderNavigationProps) {
  return (
    <footer className="vocabulary-navigation absolute inset-x-0 bottom-0 z-2 max-h-[45%] shrink-0 overflow-auto border-t border-ui-border bg-(--reader-paper) [--theme-foreground:#142a22] [--theme-muted:#142a22] [&:not(:has([aria-expanded=true],:focus-visible))]:translate-y-[110%] @max-[19rem]:[&_button]:min-w-11 @max-[19rem]:[&_button]:px-0 @max-[19rem]:[&_button:last-child]:col-span-full @max-[19rem]:[&_button:last-child]:justify-self-center px-[max(0.25rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] text-ui-foreground">
      <nav
        ref={navigationRef}
        aria-label="Page navigation"
        className="mx-auto grid max-w-xl grid-cols-[auto_auto_auto_1fr] @max-[19rem]:grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-0.5"
      >
        <Button
          variant="ghost"
          size="compact"
          className="min-h-11 min-w-11 px-0"
          aria-label="Previous page"
          disabled={page === 1}
          onClick={() => onPageChange(page - 1)}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="m10 3-5 5 5 5" />
          </svg>
        </Button>
        <PageJump page={page} onJump={onPageChange} />
        <Button
          variant="ghost"
          size="compact"
          className="min-h-11 min-w-11 px-0"
          aria-label="Next page"
          disabled={page === pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="m6 3 5 5-5 5" />
          </svg>
        </Button>
        <Button
          ref={controlsToggle}
          variant="ghost"
          size="compact"
          className="min-h-11 justify-self-end"
          aria-expanded={controlsOpen}
          onClick={onToggleControls}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M1 5h14M1 11h14M5 2v6m6 0v6" />
          </svg>
          {controlsOpen ? 'Hide controls' : 'Show controls'}
        </Button>
      </nav>
    </footer>
  )
}
