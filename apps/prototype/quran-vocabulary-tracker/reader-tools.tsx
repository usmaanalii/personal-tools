import { Button, IconButton } from '@scratch-pages/ui'
import { type ReactNode, type Ref, useId, useRef } from 'react'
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
  readButton,
  onClose,
  onChangeLayout,
  aayahView = false,
  highlights,
  coverage,
  onReview,
}: {
  readonly onReview?: (() => void) | undefined
  readonly panelRef?: Ref<HTMLElement>
  readonly readButton?: Ref<HTMLButtonElement>
  readonly onClose: () => void
  readonly onChangeLayout: () => void
  readonly aayahView?: boolean
  readonly highlights?: Parameters<typeof ReaderSettings>[0]['highlights']
  readonly coverage?: ReactNode
  readonly reading: ReadingControls
  readonly page: number
}) {
  const titleId = useId()
  const afterMenu = useRef<() => void>(undefined)

  return (
    <section
      ref={panelRef}
      aria-labelledby={titleId}
      className="reading-controls grid px-3 py-1 [&_a]:box-border [&_a]:min-h-11 [&_a]:rounded-ui-control [&_a]:border-0 [&_a]:bg-transparent [&_a]:px-2 [&_a]:font-ui-body [&_a]:text-sm [&_a]:font-bold [&_a]:text-ui-muted [&_a]:no-underline [&_a:hover]:bg-ui-background"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return

        event.preventDefault()
        onClose()
      }}
    >
      <header className="flex flex-wrap items-center gap-1">
        <h2
          id={titleId}
          className="m-0 me-auto flex items-center gap-1 text-base font-semibold min-[23rem]:gap-2 min-[23rem]:ps-2"
        >
          <PrototypeLogo
            name="vocabulary"
            className="size-6 shrink-0 min-[23rem]:size-7"
          />
          Reading controls
        </h2>

        <Button
          ref={readButton}
          icon="read"
          variant="ghost"
          size="compact"
          aria-current="page"
          className="aria-[current=page]:bg-(--reader-selected) aria-[current=page]:text-(--reader-ink)"
          onClick={onClose}
        >
          Read
        </Button>

        <IconButton
          icon="close"
          label="Close reading controls"
          onClick={onClose}
        />
      </header>

      <div className="flex flex-wrap items-start gap-2">
        <PrototypePageMenu
          onCloseAutoFocus={(event) => {
            const action = afterMenu.current

            if (!action) return

            afterMenu.current = undefined
            event.preventDefault()
            action()
          }}
        >
          <ReadingMenuLinks reading={aayahView ? 'aayah' : reading} page={page}>
            <ReaderSettings
              aayahView={aayahView}
              onChangeLayout={() => {
                afterMenu.current = onChangeLayout
              }}
              onBackToReading={() => {
                afterMenu.current = onClose
              }}
              highlights={highlights}
              coverage={coverage}
            />
          </ReadingMenuLinks>
        </PrototypePageMenu>

        <Button variant="ghost" size="compact" onClick={onChangeLayout}>
          {aayahView ? 'Page view' : 'Aayah view'}
        </Button>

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
      </div>

      <nav
        aria-label="Page links"
        className="flex flex-wrap items-center justify-between border-t border-ui-border [&>div]:contents [&>div]:font-[family-name:inherit]"
      >
        <PrototypeToolbarSlot />
      </nav>
    </section>
  )
}
