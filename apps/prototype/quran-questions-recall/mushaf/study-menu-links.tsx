import { Button, DialogClose } from '@scratch-pages/ui'
import { useState, type ReactNode } from 'react'
import { PrototypeToolbarSlot } from '@prototype/src/app/prototype-layout'
import {
  LayoutSettings,
  type ReadingControls,
} from '@prototype/src/features/mushaf/reading-controls'
import { layoutNames } from '@prototype/src/features/mushaf/reading-layout'

export function StudyMenuLinks({
  reading,
  children,
}: {
  readonly reading: ReadingControls
  readonly children?: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      {!expanded && children}

      <Button
        variant="ghost"
        icon="settings"
        className="justify-start! px-2! text-start font-semibold! text-inherit!"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        Reading settings
        <span className="ms-auto text-sm font-normal text-ui-muted">
          {layoutNames[reading.layout]}
        </span>
      </Button>

      {expanded && (
        <section
          aria-label="Reading settings"
          className="grid min-w-0 gap-3 pb-2"
        >
          <LayoutSettings controls={reading} />

          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </section>
      )}

      <PrototypeToolbarSlot />
    </>
  )
}
