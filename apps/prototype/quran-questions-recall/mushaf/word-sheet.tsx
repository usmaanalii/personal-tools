import {
  DialogRoot,
  DialogContent,
  DialogClose,
  DialogTitle,
  IconButton,
} from '@scratch-pages/ui'
import { type ReactNode, useState } from 'react'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus({ preventScroll: true })
}

export function WordSheet({
  word,
  title,
  action,
  preview,
  back,
  onClose,
  children,
}: {
  readonly word: MushafWordActivation
  readonly title: string
  readonly action?: ReactNode
  readonly preview?: string
  readonly back?: ReactNode
  readonly onClose: () => void
  readonly children: ReactNode
}) {
  const [above] = useState(
    () => word.trigger.getBoundingClientRect().top > window.innerHeight / 2,
  )
  const expanded = Boolean(back)
  const closeLabel = preview === undefined ? 'Close study' : 'Close preview'

  return (
    <DialogRoot open onOpenChange={onClose}>
      <DialogContent
        overlayClassName={expanded ? 'bg-ui-surface!' : 'bg-transparent!'}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (document.activeElement === document.body)
            word.trigger.focus({ preventScroll: true })
        }}
        className={
          expanded
            ? 'flex h-dvh! max-h-dvh! w-full! max-w-3xl flex-col rounded-none! border-0! px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] shadow-none! **:box-border'
            : `m-0! max-h-[46dvh]! w-full! rounded-none! px-3 pb-3 shadow-none! **:box-border lg:inset-y-0! lg:right-0! lg:left-auto! lg:my-auto! lg:max-h-[90dvh]! lg:w-[min(26rem,calc(50vw-18rem))]! ${above ? 'bottom-auto!' : 'top-auto!'}`
        }
      >
        <div
          className={`sticky top-0 z-10 flex items-center justify-between bg-ui-surface ${action ? 'pt-2 pb-1 text-ui-foreground [&>h2]:text-2xl' : 'text-ui-primary'}`}
        >
          {back}

          <DialogTitle
            key={`title-${title}`}
            tabIndex={-1}
            ref={preview ? undefined : focusHeading}
            className={preview ? 'sr-only' : 'm-0 font-serif text-lg'}
          >
            {title}
          </DialogTitle>

          {preview && (
            <h3
              key={preview}
              tabIndex={-1}
              ref={focusHeading}
              className="m-0 grow font-serif text-lg"
            >
              {preview}
            </h3>
          )}

          {action ?? (
            <DialogClose asChild>
              <IconButton
                icon="close"
                label={expanded ? 'Close search' : closeLabel}
              />
            </DialogClose>
          )}
        </div>

        {children}
      </DialogContent>
    </DialogRoot>
  )
}
