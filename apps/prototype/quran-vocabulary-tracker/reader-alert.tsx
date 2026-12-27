import { Icon } from '@scratch-pages/ui'
import type { ReactNode } from 'react'

export function ReaderAlert({
  id,
  children,
}: {
  readonly id?: string
  readonly children: ReactNode
}) {
  return (
    <p
      id={id}
      role="alert"
      className="m-0 flex items-start gap-2 rounded-ui-control bg-[#f1edda] p-2 text-[#494222]"
    >
      <Icon name="alert" />

      <span>{children}</span>
    </p>
  )
}
