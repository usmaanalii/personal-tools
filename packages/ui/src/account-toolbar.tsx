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
  variant = 'primary',
}: {
  readonly href: string
  readonly children: ReactNode
  readonly variant?: 'primary' | 'outline'
}) {
  const variantClasses =
    variant === 'outline'
      ? 'border border-ui-border text-ui-primary hover:bg-ui-background'
      : 'bg-ui-primary text-ui-on-primary hover:bg-ui-primary-hover'

  return (
    <a
      href={href}
      className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded-ui-control px-3 text-sm font-bold wrap-anywhere no-underline ${variantClasses} ${focusClasses}`}
    >
      {children}
    </a>
  )
}

export function ProfileLink({
  href,
  identityLabel,
}: {
  readonly href: string
  readonly identityLabel: string
}) {
  const [initial] = identityLabel.trim()

  return (
    <AccountLink href={href} variant="outline">
      {initial && (
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full bg-ui-background text-xs uppercase"
        >
          {initial.toUpperCase()}
        </span>
      )}
      Profile
    </AccountLink>
  )
}
