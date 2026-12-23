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
      <svg
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 7v6m0 4h.01" />
      </svg>
      <span>{children}</span>
    </p>
  )
}
