'use client'

import type { Auth, EmailLinkAuth, Session } from '@scratch-pages/auth'
import { AccountDeletionDialog, Button, EmailLinkForm } from '@scratch-pages/ui'
import googleSignInArtwork from '@scratch-pages/ui/google-sign-in.png'
import Image from 'next/image'
import { useState } from 'react'
import { z } from 'zod'
import { accountDeletionActions } from './account-deletion-actions'

type AccountActions = Pick<Auth, 'signIn' | 'signOut'> & Partial<EmailLinkAuth>

const callbackMessages = {
  denied: 'Google sign-in was cancelled or denied.',
  failed:
    'Could not finish sign-in. For email sign-in, request a new link and open it in this browser.',
  'link-expired':
    'This sign-in link is invalid or expired. Request a new link.',
}

const signInResponse = z.object({ url: z.url() })

function getBrowserActions(returnTo?: '/' | '/profile'): AccountActions {
  const query = returnTo ? `?${new URLSearchParams({ returnTo })}` : ''

  return {
    async signIn() {
      const response = await fetch(`/auth/sign-in${query}`, { method: 'POST' })
      if (!response.ok) throw new Error('Could not open Google')
      const { url } = signInResponse.parse(await response.json())
      window.location.assign(url)
    },
    async signOut() {
      const response = await fetch('/auth/sign-out', { method: 'POST' })
      if (!response.ok) throw new Error('Could not sign out')
      window.location.assign('/')
    },
    async requestEmailLink(email) {
      const response = await fetch(`/auth/email-link${query}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (response.status === 429) return 'rate-limited'
      if (!response.ok)
        throw new Error('Could not request an email sign-in link.')
      return 'accepted'
    },
  }
}

export function AccountControls({
  session,
  actions,
  callback,
  deletionEnabled = false,
  verifiedIntent,
  title,
  returnTo,
}: {
  readonly session: Session
  readonly actions?: AccountActions
  readonly deletionEnabled?: boolean
  readonly verifiedIntent?: string | undefined
  readonly callback?: keyof typeof callbackMessages | undefined
  readonly title?: string
  readonly returnTo?: '/' | '/profile'
}) {
  const [phase, setPhase] = useState<'initial' | 'idle' | 'pending' | 'failed'>(
    'initial',
  )
  const [confirmation, setConfirmation] = useState(verifiedIntent)
  const accountActions = actions ?? getBrowserActions(returnTo)
  const pending = phase === 'pending'
  const signedIn = session.status === 'authenticated'
  const label = signedIn ? 'Sign out' : 'Sign in with Google'
  const progress = signedIn ? 'Signing out…' : 'Opening Google…'

  async function activate() {
    setPhase('pending')
    try {
      await (signedIn ? accountActions.signOut() : accountActions.signIn())
      setPhase('idle')
    } catch {
      setPhase('failed')
    }
  }

  return (
    <section
      id="account"
      aria-label={title ?? 'Sign-in options'}
      className="mt-6"
      tabIndex={-1}
    >
      {title && <h2 className="mb-3 text-lg font-bold">{title}</h2>}
      {phase === 'initial' && callback && (
        <p role="alert" className="mb-4 text-ui-error">
          {callbackMessages[callback]}
        </p>
      )}
      {signedIn && (
        <p className="mb-4 wrap-anywhere">
          Signed in as {session.identity.label}
        </p>
      )}
      <Button
        type="button"
        variant={signedIn ? 'outline' : 'ghost'}
        size={signedIn ? 'default' : 'compact'}
        className="max-w-full"
        disabled={pending}
        onClick={() => {
          void activate()
        }}
      >
        {pending || signedIn ? (
          pending ? (
            progress
          ) : (
            label
          )
        ) : (
          <Image
            className="h-auto min-w-0"
            src={googleSignInArtwork}
            alt={label}
            width={180}
            height={40}
            unoptimized
          />
        )}
      </Button>
      {deletionEnabled && session.status === 'authenticated' && (
        <fieldset className="m-0 mt-4 min-w-0 border-0 border-t border-ui-border px-0 pt-3 pb-0">
          <legend className="sr-only">Account deletion</legend>
          <AccountDeletionDialog
            key={session.identity.id}
            identity={session.identity}
            deletion={accountDeletionActions}
            verifiedIntent={confirmation}
            onDismiss={() => setConfirmation(undefined)}
            onDeleted={() =>
              window.location.replace('/?deletion=deleted#account')
            }
            disabled={pending}
          />
        </fieldset>
      )}
      {!signedIn && accountActions.requestEmailLink && (
        <EmailLinkForm
          requestLink={accountActions.requestEmailLink}
          disabled={pending}
          presentation="inline"
        />
      )}
      <p role="status" className="sr-only">
        {pending ? progress : ''}
      </p>
      {phase === 'failed' && (
        <p role="alert" className="mt-3 text-ui-error">
          {signedIn
            ? 'Could not sign out. Try again.'
            : 'Could not open Google. Try again.'}
        </p>
      )}
    </section>
  )
}
