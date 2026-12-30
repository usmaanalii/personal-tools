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
  preview,
  onClose,
  children,
}: {
  readonly word: MushafWordActivation
  readonly title: string
  readonly preview?: string
  readonly onClose: () => void
  readonly children: ReactNode
}) {
  const [above] = useState(
    () => word.trigger.getBoundingClientRect().top > window.innerHeight / 2,
  )

  return (
    <DialogRoot open onOpenChange={onClose}>
      <DialogContent
        overlayClassName="bg-transparent!"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (document.activeElement === document.body)
            word.trigger.focus({ preventScroll: true })
        }}
        className={`m-0! max-h-[46dvh]! w-full! rounded-none! px-3 pb-3 shadow-none! **:box-border lg:inset-y-0! lg:right-0! lg:left-auto! lg:my-auto! lg:max-h-[90dvh]! lg:w-[min(26rem,calc(50vw-18rem))]! ${above ? 'bottom-auto!' : 'top-auto!'}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between bg-ui-surface text-ui-primary">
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
              className="m-0 font-serif text-lg"
            >
              {preview}
            </h3>
          )}

          <DialogClose asChild>
            <IconButton
              icon="close"
              label={preview === undefined ? 'Close study' : 'Close preview'}
            />
          </DialogClose>
        </div>

        {children}
      </DialogContent>
    </DialogRoot>
  )
}
