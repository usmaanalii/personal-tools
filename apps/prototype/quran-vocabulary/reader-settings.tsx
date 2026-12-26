import { vocabularyTypeClassName } from './vocabulary-type'
import {
  Button,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from '@scratch-pages/ui'
import { type ReactNode, useRef, useState } from 'react'
import { StudyHeader } from './study-navigation'

export function ReaderSettings({
  editionControl,
  aayahView,
  onChangeLayout,
  onBackToReading,
  highlights,
  coverage,
}: {
  readonly editionControl?: ReactNode
  readonly aayahView: boolean
  readonly onChangeLayout: () => void
  readonly onBackToReading: () => void
  readonly highlights?:
    | { readonly enabled: boolean; readonly toggle: () => void }
    | undefined
  readonly coverage?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const afterClose = useRef<() => void>(undefined)
  const trigger = useRef<HTMLButtonElement>(null)

  function leave(action: () => void) {
    afterClose.current = action
    setOpen(false)
  }

  return (
    <DialogRoot open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button ref={trigger} icon="settings" variant="ghost" size="compact">
          Reading settings
        </Button>
      </DialogTrigger>

      <DialogContent
        className={`${vocabularyTypeClassName} !h-dvh !max-h-dvh !w-full !rounded-none !border-0 !bg-[#f8faf5] !text-[#152821] sm:!h-fit sm:!max-h-[90dvh] sm:!max-w-lg sm:!rounded-ui-card`}
        onCloseAutoFocus={(event) => {
          const action = afterClose.current
          if (!action && trigger.current?.isConnected) return

          afterClose.current = undefined
          event.preventDefault()
          action?.()
        }}
      >
        <StudyHeader>
          <span className="text-sm">Reading settings</span>
        </StudyHeader>

        <div className="grid gap-3 px-5 py-4">
          <DialogTitle className="!m-0 !text-2xl !font-semibold">
            Reading settings
          </DialogTitle>

          {editionControl}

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
                <span aria-hidden="true">
                  {highlights.enabled ? 'On' : 'Off'}
                </span>
              </Button>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-ui-border pt-3">
            <div>
              <h3 className="m-0 text-base font-semibold">Reading layout</h3>

              <p className="m-0 text-sm text-ui-muted">
                Choose a printed page or a list of aayahs.
              </p>
            </div>

            <Button
              variant="ghost"
              size="compact"
              className="shrink-0"
              onClick={() => leave(onChangeLayout)}
            >
              {aayahView ? 'Mushaf view' : 'Aayah view'}
            </Button>
          </div>

          {coverage}

          <Button
            className="justify-self-start"
            variant="ghost"
            size="compact"
            onClick={() => leave(onBackToReading)}
            icon="back"
          >
            Back to reading
          </Button>
        </div>
      </DialogContent>
    </DialogRoot>
  )
}
