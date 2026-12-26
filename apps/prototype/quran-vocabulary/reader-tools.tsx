import { Button, IconButton } from '@scratch-pages/ui'
import { type ReactNode, type Ref, useId } from 'react'
import { ReaderSettings } from './reader-settings'
import { PrototypeToolbarSlot } from '../src/app/prototype-layout'

export function ReaderTools({
  editionControl,
  panelRef,
  readButton,
  onClose,
  onChangeLayout,
  aayahView = false,
  highlights,
  coverage,
}: {
  readonly editionControl?: ReactNode
  readonly panelRef?: Ref<HTMLElement>
  readonly readButton?: Ref<HTMLButtonElement>
  readonly onClose: () => void
  readonly onChangeLayout: () => void
  readonly aayahView?: boolean
  readonly highlights?: Parameters<typeof ReaderSettings>[0]['highlights']
  readonly coverage?: ReactNode
}) {
  const titleId = useId()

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
        <h2 id={titleId} className="m-0 me-auto ps-2 text-base font-semibold">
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
        <ReaderSettings
          editionControl={editionControl}
          aayahView={aayahView}
          onChangeLayout={onChangeLayout}
          onBackToReading={onClose}
          highlights={highlights}
          coverage={coverage}
        />

        <Button variant="ghost" size="compact" onClick={onChangeLayout}>
          {aayahView ? 'Mushaf view' : 'Aayah view'}
        </Button>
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
