import { Button, DialogClose } from '@scratch-pages/ui'
import { type ReactNode, useState } from 'react'
import { PrototypeToolbarSlot } from '../../app/prototype-layout'
import { LayoutSettings, type ReadingControls } from './reading-controls'
import { layoutNames } from './reading-layout'

export function ReadingMenuLinks({
  reading,
  menuLinks,
  children,
  ...settings
}: {
  readonly reading: ReadingControls | 'aayah'
  readonly page?: number
  readonly menuLinks?: ReactNode
  readonly children?: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      {!expanded && menuLinks}

      <Button
        variant="ghost"
        icon="settings"
        data-reading-menu={
          reading === 'aayah' ? 'Vocabulary Tracker' : reading.reader
        }
        className="min-w-0 flex-wrap justify-start! gap-y-0! px-2! text-start font-semibold! text-inherit!"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="min-w-min flex-1">Reading settings</span>{' '}
        <span className="ms-auto text-sm font-normal text-ui-muted">
          {reading === 'aayah' ? 'Aayah view' : layoutNames[reading.layout]}
        </span>
      </Button>

      {expanded && (
        <section
          aria-label="Reading settings"
          className="grid min-w-0 gap-3 pb-2"
        >
          {reading !== 'aayah' && (
            <LayoutSettings controls={reading} {...settings} />
          )}

          {children}

          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </section>
      )}

      <PrototypeToolbarSlot />
    </>
  )
}
