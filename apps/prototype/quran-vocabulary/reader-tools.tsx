import { AccountLink, Button } from '@scratch-pages/ui'
import { type ReactNode, type Ref, useId } from 'react'
import { vocabularyLibraryPath } from './paths'
import { ReaderSettings } from './reader-settings'

export function ReaderTools({
  panelRef,
  readButton,
  findButton,
  onClose,
  onFind,
  onChangeLayout,
  aayahView = false,
  showVocabulary = false,
  settings,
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
  readonly settings?: ReactNode
  readonly highlights?: Parameters<typeof ReaderSettings>[0]['highlights']
  readonly coverage?: ReactNode
}) {
  const titleId = useId()

  return (
    <section
      ref={panelRef}
      aria-labelledby={titleId}
      className="grid gap-2 px-3 py-2"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return

        event.preventDefault()
        onClose()
      }}
    >
      <header className="flex items-center justify-between">
        <h2 id={titleId} className="m-0 text-base font-semibold">
          Reading controls
        </h2>
        <Button
          variant="ghost"
          size="compact"
          aria-label="Close reading controls"
          onClick={onClose}
        >
          Close
        </Button>
      </header>
      <nav
        aria-label="Reading destinations"
        className="flex flex-wrap items-center gap-1 border-b border-ui-border pb-1"
      >
        <Button
          ref={readButton}
          variant="ghost"
          size="compact"
          aria-current="page"
          className="bg-[#d9ed9e] text-[#152821]"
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
        >
          {settings}
        </ReaderSettings>
        <Button variant="ghost" size="compact" onClick={onChangeLayout}>
          {aayahView ? 'Mushaf view' : 'Aayah view'}
        </Button>
      </div>
      <p className="m-0 text-sm text-ui-muted">
        Choose a word to see its meaning.
      </p>
    </section>
  )
}
