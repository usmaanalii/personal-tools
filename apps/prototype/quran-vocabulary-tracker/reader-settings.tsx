import { Button, DialogClose } from '@scratch-pages/ui'
import type { ReactNode } from 'react'

export function ReaderSettings({
  onBackToReading,
  highlights,
  coverage,
}: {
  readonly onBackToReading: () => void
  readonly highlights?:
    | { readonly enabled: boolean; readonly toggle: () => void }
    | undefined
  readonly coverage?: ReactNode
}) {
  return (
    <>
      {highlights && (
        <div className="flex items-center justify-between gap-3 border-t border-ui-border pt-3">
          <div>
            <h3 className="m-0 text-base font-semibold">
              Highlight known words
            </h3>

            <p className="m-0 text-sm text-ui-muted">
              Underline words you have marked as known.
            </p>
          </div>

          <Button
            variant="ghost"
            size="compact"
            aria-label={`Highlight known words, ${highlights.enabled ? 'On' : 'Off'}`}
            aria-pressed={highlights.enabled}
            onClick={highlights.toggle}
          >
            <span aria-hidden="true">{highlights.enabled ? 'On' : 'Off'}</span>
          </Button>
        </div>
      )}

      {coverage}

      <DialogClose asChild>
        <Button
          className="justify-self-start"
          variant="ghost"
          size="compact"
          onClick={onBackToReading}
          icon="back"
        >
          Back to reading
        </Button>
      </DialogClose>
    </>
  )
}
