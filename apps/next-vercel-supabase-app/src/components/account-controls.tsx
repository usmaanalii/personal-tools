'use client'

import type { Auth, EmailLinkAuth, Session } from '@scratch-pages/auth'
import { AccountDeletionDialog, Button, EmailLinkForm } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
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

const browserActions: AccountActions = {
  async signIn() {
    const response = await fetch('/auth/sign-in', { method: 'POST' })
    if (!response.ok) throw new Error('Could not open Google')
    const { url } = signInResponse.parse(await response.json())
    window.location.assign(url)
  },
  async signOut() {
    const response = await fetch('/auth/sign-out', { method: 'POST' })
    if (!response.ok) throw new Error('Could not sign out')
    window.location.reload()
  },
  async requestEmailLink(email) {
    const response = await fetch('/auth/email-link', {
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

export function AccountControls({
  session,
  actions = browserActions,
  callback,
  deletionEnabled = false,
  deletionReturn,
  verifiedIntent,
}: {
  readonly session: Session
  readonly actions?: AccountActions
  readonly deletionEnabled?: boolean
  readonly deletionReturn?: 'invalid' | 'deleted' | undefined
  readonly verifiedIntent?: string | undefined
  readonly callback?: keyof typeof callbackMessages | undefined
}) {
  const [phase, setPhase] = useState<'initial' | 'idle' | 'pending' | 'failed'>(
    'initial',
  )
  const [confirmation, setConfirmation] = useState(verifiedIntent)
  const deletedMessage = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (deletionReturn === 'deleted') deletedMessage.current?.focus()
  }, [deletionReturn])

  const pending = phase === 'pending'
  const signedIn = session.status === 'authenticated'
  const label = signedIn ? 'Sign out' : 'Sign in with Google'
  const progress = signedIn ? 'Signing out…' : 'Opening Google…'

  async function activate() {
    setPhase('pending')
    try {
      await (signedIn ? actions.signOut() : actions.signIn())
      setPhase('idle')
    } catch {
      setPhase('failed')
    }
  }

  return (
    <section
      id="account"
      aria-labelledby="account-heading"
      className="mt-8"
      tabIndex={-1}
    >
      <h2 id="account-heading" className="mb-3 text-2xl">
        Account
      </h2>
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
        disabled={pending}
        onClick={() => {
          void activate()
        }}
      >
        {pending ? progress : label}
      </Button>
      {deletionReturn === 'invalid' && (
        <p role="alert" className="mt-3 text-ui-error">
          This deletion link is invalid or expired. Request a new link from your
          account.
        </p>
      )}
      {deletionReturn === 'deleted' && !signedIn && (
        <p ref={deletedMessage} role="status" tabIndex={-1}>
          Account deleted.
        </p>
      )}
      {deletionEnabled && session.status === 'authenticated' && (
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
      )}
      {!signedIn && actions.requestEmailLink && (
        <EmailLinkForm
          requestLink={actions.requestEmailLink}
          disabled={pending}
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
