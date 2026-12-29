import { Button, IconButton } from '@scratch-pages/ui'
import { type ReactNode, type Ref, useRef } from 'react'
import { ReaderSettings } from './reader-settings'
import {
  PrototypePageMenu,
  PrototypeToolbarSlot,
} from '../src/app/prototype-layout'
import { ReadingMenuLinks } from '../src/features/mushaf/reading-menu-links'
import type { ReadingControls } from '../src/features/mushaf/reading-controls'
import { PrototypeLogo } from '../src/app/prototype-logo'

export function ReaderTools({
  reading,
  page,
  panelRef,
  closeButton,
  onClose,
  highlights,
  coverage,
  onReview,
}: {
  readonly onReview?: (() => void) | undefined
  readonly panelRef?: Ref<HTMLElement>
  readonly closeButton?: Ref<HTMLButtonElement>
  readonly onClose: () => void
  readonly highlights?: Parameters<typeof ReaderSettings>[0]['highlights']
  readonly coverage?: ReactNode
  readonly reading: ReadingControls
  readonly page: number
}) {
  const afterMenu = useRef<() => void>(undefined)

  return (
    <section
      ref={panelRef}
      aria-label="Reading controls"
      className="reading-controls grid px-3 py-1 [&_a]:box-border [&_a]:min-h-11 [&_a]:rounded-ui-control [&_a]:border-0 [&_a]:bg-transparent [&_a]:px-2 [&_a]:font-ui-body [&_a]:text-sm [&_a]:font-bold [&_a]:text-ui-muted [&_a]:no-underline [&_a:hover]:bg-ui-background"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return

        event.preventDefault()
        onClose()
      }}
    >
      <header className="flex flex-wrap items-center gap-1">
        <PrototypeLogo name="vocabulary" className="size-7 shrink-0" />

        <PrototypePageMenu
          onCloseAutoFocus={(event) => {
            const action = afterMenu.current

            if (!action) return

            afterMenu.current = undefined
            event.preventDefault()
            action()
          }}
        >
          <ReadingMenuLinks reading={reading} page={page}>
            <ReaderSettings
              onBackToReading={() => {
                afterMenu.current = onClose
              }}
              highlights={highlights}
              coverage={coverage}
            />
          </ReadingMenuLinks>
        </PrototypePageMenu>

        {onReview && (
          <Button
            variant="ghost"
            size="compact"
            aria-haspopup="dialog"
            onClick={onReview}
          >
            Review
          </Button>
        )}

        <IconButton
          ref={closeButton}
          className="ms-auto"
          icon="close"
          label="Close reading controls"
          onClick={onClose}
        />
      </header>

      <nav
        aria-label="Page links"
        className="flex flex-wrap items-center justify-between border-t border-ui-border [&>div]:contents [&>div]:font-[family-name:inherit]"
      >
        <PrototypeToolbarSlot />
      </nav>
    </section>
  )
}
