import { Icon, IconButton } from '@scratch-pages/ui'
import type { ComponentProps, Ref } from 'react'
import { pageCount } from '../src/features/mushaf/mushaf-page'
import { PageJump } from './page-jump'
import { vocabularyLibraryPath } from './paths'

type ReaderNavigationProps = {
  readonly page: number
  readonly onPageChange: (page: number) => void
  readonly controlsOpen: boolean
  readonly onToggleControls: ComponentProps<typeof IconButton>['onClick']
  readonly controlsToggle?: Ref<HTMLButtonElement>
  readonly navigationRef?: Ref<HTMLElement>
  readonly findButton?: Ref<HTMLButtonElement>
  readonly onFind: () => void
  readonly onClose: () => void
  readonly showVocabulary: boolean
}

export function ReaderNavigation({
  page,
  onPageChange,
  controlsOpen,
  onToggleControls,
  controlsToggle,
  navigationRef,
  findButton,
  onFind,
  onClose,
  showVocabulary,
}: ReaderNavigationProps) {
  return (
    <footer className="vocabulary-navigation absolute inset-x-0 bottom-0 z-2 max-h-[45%] shrink-0 overflow-auto border-t border-ui-border bg-(--reader-paper) [--theme-foreground:#142a22] [--theme-muted:#142a22] [&:not(:has([aria-expanded=true],:focus-visible))]:translate-y-[110%] px-[max(0.25rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] text-ui-foreground">
      <nav
        ref={navigationRef}
        aria-label="Page navigation"
        className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-0.5 [&_button]:focus-visible:-outline-offset-3"
        onKeyDown={(event) => {
          if (!controlsOpen || event.key !== 'Escape' || event.defaultPrevented)
            return

          event.preventDefault()
          onClose()
        }}
      >
        <div className="flex items-center @max-[23rem]:[&_button]:px-0 @max-[23rem]:[&_button]:text-xs">
          <IconButton
            icon="previous"
            label="Previous page"
            disabled={page === 1}
            onClick={() => onPageChange(page - 1)}
          />

          <PageJump page={page} onJump={onPageChange} />

          <IconButton
            icon="next"
            label="Next page"
            disabled={page === pageCount}
            onClick={() => onPageChange(page + 1)}
          />
        </div>

        <div className="ms-auto flex flex-wrap items-center gap-0.5">
          {controlsOpen && (
            <>
              <IconButton
                ref={findButton}
                icon="search"
                label="Find"
                aria-haspopup="dialog"
                onClick={onFind}
              />

              {showVocabulary && (
                <a
                  href={vocabularyLibraryPath}
                  className="inline-flex min-h-11 items-center gap-1 rounded-ui-control px-1 text-sm font-bold text-inherit no-underline hover:bg-ui-background focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ui-focus @max-[23rem]:px-0 @max-[23rem]:text-xs @max-[23rem]:[&_svg]:hidden"
                >
                  <Icon name="library" />
                  Vocabulary
                </a>
              )}
            </>
          )}

          <IconButton
            ref={controlsToggle}
            icon="controls"
            label={controlsOpen ? 'Hide controls' : 'Show controls'}
            aria-expanded={controlsOpen}
            onClick={onToggleControls}
          />
        </div>
      </nav>
    </footer>
  )
}
