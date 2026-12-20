import type { Session } from '@scratch-pages/auth'
import { AccountLink, AccountToolbar, ProfileLink } from '@scratch-pages/ui'
import { createContext, type ReactNode, useContext } from 'react'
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
        <header>
          {toolbarPlacement === 'account' ? (
            <AccountToolbar homeHref={import.meta.env.BASE_URL} />
          ) : (
            <PrototypeToolbarSlot />
          )}
        </header>
      )}
      {children}
    </AccountSession>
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
