import type { ComponentProps } from 'react'
import { Button, Icon } from '@scratch-pages/ui'

export function SaveButton({
  busy,
  children,
  icon,
  ...props
}: Omit<ComponentProps<typeof Button>, 'className' | 'aria-busy'> & {
  readonly busy: boolean
}) {
  return (
    <Button
      {...props}
      aria-busy={busy}
      className="relative disabled:aria-busy:opacity-100"
    >
      <span
        className={`inline-flex items-center justify-center gap-2 ${busy ? 'opacity-0' : ''}`}
      >
        {icon && (
          <span className="hidden min-[22rem]:inline-flex">
            <Icon name={icon} />
          </span>
        )}

        {children}
      </span>

      {busy && (
        <span
          aria-hidden="true"
          className="absolute size-5 rounded-full border-2 border-solid border-current border-r-transparent motion-safe:animate-spin"
        />
      )}
    </Button>
  )
}
