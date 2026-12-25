import { AccountLink, Button } from '@scratch-pages/ui'
import { type ReactNode, type Ref, useId } from 'react'
import { vocabularyLibraryPath } from './paths'
import { ReaderSettings } from './reader-settings'
import { PrototypeToolbarSlot } from '../src/app/prototype-layout'

export function ReaderTools({
  panelRef,
  readButton,
  findButton,
  onClose,
  onFind,
  onChangeLayout,
  aayahView = false,
  showVocabulary = false,
  highlights,
  coverage,
}: {
  readonly panelRef?: Ref<HTMLElement>
  readonly readButton?: Ref<HTMLButtonElement>
  readonly findButton?: Ref<HTMLButtonElement>
  readonly onClose: () => void
  readonly onFind: () => void
  readonly onChangeLayout: () => void
  readonly aayahView?: boolean
  readonly showVocabulary?: boolean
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
      <header className="flex items-center justify-between">
        <h2 id={titleId} className="m-0 ps-2 text-base font-semibold">
          Reading controls
        </h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close reading controls"
          onClick={onClose}
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 20 20"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M5 5l10 10M15 5 5 15" />
          </svg>
        </Button>
      </header>
      <nav
        aria-label="Reading destinations"
        className="flex flex-wrap items-center gap-1"
      >
        <Button
          ref={readButton}
          variant="ghost"
          size="compact"
          aria-current="page"
          className="aria-[current=page]:bg-(--reader-selected) aria-[current=page]:text-(--reader-ink)"
          onClick={onClose}
        >
          Read
        </Button>
        <Button
          ref={findButton}
          variant="ghost"
          size="compact"
          aria-haspopup="dialog"
          onClick={onFind}
        >
          Find
        </Button>
        {showVocabulary && (
          <AccountLink href={vocabularyLibraryPath} variant="outline">
            Vocabulary
          </AccountLink>
        )}
      </nav>
      <div className="flex flex-wrap items-start gap-2">
        <ReaderSettings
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
