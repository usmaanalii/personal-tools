import { Button } from '@scratch-pages/ui'
import { type ReactNode, useId, useState } from 'react'

export function ReaderMore({ children }: { readonly children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="compact"
        className="min-h-11"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
      >
        More
      </Button>
      {open && (
        <div
          id={panelId}
          className="absolute end-0 top-full z-10 grid max-h-[60dvh] w-72 max-w-[calc(100vw-2rem)] gap-2 overflow-y-auto rounded-ui-card border border-ui-border bg-ui-surface p-3 shadow-ui-card"
        >
          {children}
        </div>
      )}
    </div>
  )
}
