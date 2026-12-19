import './globals.css'
import { AccountLink, AccountToolbar } from '@scratch-pages/ui'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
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
              <AccountLink href="/sign-in">Sign in</AccountLink>
            )}
            {session.status === 'authenticated' && (
              <AccountLink href="/profile" variant="outline">
                Profile
              </AccountLink>
            )}
          </AccountToolbar>
        </header>
        {children}
      </body>
    </html>
  )
}
