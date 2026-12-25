import type { Session } from '@scratch-pages/auth'
import { AccountLink, AccountToolbar, ProfileLink } from '@scratch-pages/ui'
import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useRef,
  useState,
} from 'react'
import { getProfileHref, getSignInHref } from './account-location'

export const guestSession = { status: 'guest' } satisfies Session
const AccountSession = createContext<Session | undefined>(guestSession)

export function usePrototypeSession() {
  return useContext(AccountSession)
}

export function PrototypeLayout({
  session,
  toolbarPlacement = 'header',
  children,
}: {
  readonly session: Session | undefined
  readonly toolbarPlacement?: 'header' | 'reader' | 'account'
  readonly children: ReactNode
}) {
  return (
    <AccountSession value={session}>
      {toolbarPlacement !== 'reader' && (
        <PrototypePageMenu>
          {toolbarPlacement === 'account' ? (
            <AccountToolbar homeHref={import.meta.env.BASE_URL} />
          ) : (
            <PrototypeToolbarSlot />
          )}
        </PrototypePageMenu>
      )}
      {children}
    </AccountSession>
  )
}

export function PrototypePageMenu({
  children,
}: {
  readonly children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const trigger = useRef<HTMLButtonElement>(null)

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape bubbles from the disclosure controls to close the menu and restore focus.
    <header
      className="flex min-h-14 items-center gap-1 px-2 font-ui-body text-ui-foreground"
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape' || event.defaultPrevented) return

        event.preventDefault()
        setOpen(false)
        trigger.current?.focus()
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        className="min-h-11 shrink-0 cursor-pointer rounded-ui-control border-0 bg-transparent px-3 text-sm font-semibold text-ui-foreground hover:bg-ui-background focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"
        onClick={() => setOpen((current) => !current)}
      >
        Page menu
      </button>
      <div id={panelId} className="min-w-0 flex-1" hidden={!open}>
        {children}
      </div>
    </header>
  )
}

export function PrototypeToolbarSlot({
  location = new URL(window.location.href),
}: {
  readonly location?: URL
}) {
  const session = usePrototypeSession()

  return (
    <AccountToolbar homeHref={import.meta.env.BASE_URL}>
      {session?.status === 'authenticated' && (
        <ProfileLink
          href={getProfileHref(location)}
          identityLabel={session.identity.label}
        />
      )}
      {session?.status === 'guest' && (
        <AccountLink href={getSignInHref(location)}>Sign in</AccountLink>
      )}
    </AccountToolbar>
  )
}
