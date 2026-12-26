import './globals.css'
import { AccountLink, AccountToolbar, ProfileLink } from '@scratch-pages/ui'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AccountDestination } from '../components/account-destination'
import { isAuthConfigured } from './auth/provider'
import { getPageSession } from './auth/session'

export const metadata: Metadata = {
  title: 'Next.js connection lab',
  description: 'A small Next.js app for checking a live Supabase connection.',
}

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const session = await getPageSession()

  return (
    <html
      lang="en"
      className="box-border scheme-light font-ui-body **:box-border"
    >
      <body className="m-0 bg-ui-background leading-[1.6] text-ui-foreground">
        <header>
          <AccountToolbar homeHref="/">
            {isAuthConfigured() && session.status === 'guest' && (
              <AccountDestination href="/sign-in">
                <AccountLink href="/sign-in">Sign in</AccountLink>
              </AccountDestination>
            )}

            {session.status === 'authenticated' && (
              <AccountDestination href="/profile">
                <ProfileLink
                  href="/profile"
                  identityLabel={session.identity.label}
                />
              </AccountDestination>
            )}
          </AccountToolbar>
        </header>

        {children}
      </body>
    </html>
  )
}
