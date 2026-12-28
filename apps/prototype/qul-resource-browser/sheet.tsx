import {
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  IconButton,
  Button,
} from '@scratch-pages/ui'
import { useRef, type ReactNode, type TouchEvent } from 'react'

export function useSheetSwipe(direction: 'up' | 'down', onSwipe: () => void) {
  const start = useRef<number | undefined>(undefined)

  return {
    onTouchStart(event: TouchEvent) {
      start.current =
        event.touches.length === 1 ? event.touches[0]?.clientY : undefined
    },
    onTouchEnd(event: TouchEvent) {
      const from = start.current
      const to = event.changedTouches[0]?.clientY
      start.current = undefined

      if (from === undefined || to === undefined) return

      const distance = direction === 'up' ? from - to : to - from

      if (distance > 48) onSwipe()
    },
  }
}

export function Sheet({
  title,
  children,
  primary = false,
  ...controls
}: {
  readonly title: string
  readonly children: ReactNode
  readonly primary?: boolean
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  const swipe = useSheetSwipe('down', () => controls.onOpenChange(false))

  return (
    <DialogRoot {...controls}>
      <DialogTrigger asChild>
        <Button
          variant={primary ? 'primary' : 'outline'}
          className="flex-1"
          size="compact"
        >
          {title}
        </Button>
      </DialogTrigger>

      <DialogContent
        overlayClassName="!bg-black/20"
        className="!top-auto !bottom-0 !w-full !max-w-2xl !rounded-b-none border-solid px-4 pb-[max(1rem,env(safe-area-inset-bottom))] **:box-border"
      >
        <div
          {...swipe}
          className="sticky top-0 z-10 touch-pan-x bg-ui-surface pt-2"
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-ui-border" />

          <div className="flex items-center justify-between py-1">
            <DialogTitle className="m-0 text-xl font-bold">{title}</DialogTitle>

            <DialogClose asChild>
              <IconButton label="Close panel" icon="close" />
            </DialogClose>
          </div>
        </div>

        {children}
      </DialogContent>
    </DialogRoot>
  )
}
