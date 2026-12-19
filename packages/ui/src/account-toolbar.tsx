import type { ReactNode } from 'react'

const focusClasses =
  'focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ui-focus'

export function AccountToolbar({
  homeHref,
  children,
}: {
  readonly homeHref: string
  readonly children?: ReactNode
}) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-ui-border bg-ui-surface px-4 font-ui-body text-ui-foreground">
      <a
        href={homeHref}
        className={`inline-flex min-h-11 items-center font-semibold text-ui-foreground ${focusClasses}`}
      >
        Home
      </a>
      {children}
    </div>
  )
}

export function AccountLink({
  href,
  children,
}: {
  readonly href: string
  readonly children: ReactNode
}) {
  return (
    <a
      href={href}
      className={`inline-flex min-h-11 items-center rounded-ui-control bg-ui-primary px-3 text-sm font-bold text-ui-on-primary no-underline hover:bg-ui-primary-hover ${focusClasses}`}
    >
      {children}
    </a>
  )
}
