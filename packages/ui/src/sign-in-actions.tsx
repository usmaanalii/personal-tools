'use client'

import { type ComponentProps, useEffect, useState } from 'react'
import { Button } from './button'
import { EmailLinkForm } from './email-link-form'
import googleSignInArtwork from './google-sign-in.png'

type EmailForm = ComponentProps<typeof EmailLinkForm>
type ActionStatus = 'pending' | 'failed'

export function SignInActions({
  auth,
  emailConfirmed,
  emailConfirmation,
  emailPresentation,
  onStart,
}: {
  readonly auth: {
    readonly signIn: () => Promise<void>
    readonly requestEmailLink?: EmailForm['requestLink'] | undefined
  }
  readonly emailConfirmed: boolean
  readonly emailConfirmation?: EmailForm['confirmation']
  readonly emailPresentation: 'inline' | 'disclosure'
  readonly onStart: () => void
}) {
  const [signInState, setSignInState] = useState<ActionStatus>()
  const { requestEmailLink } = auth
  const [sending, setSending] = useState(false)

  useEffect(() => {
    function resetRedirect(event: PageTransitionEvent) {
      if (event.persisted) setSignInState(undefined)
    }

    window.addEventListener('pageshow', resetRedirect)

    return () => window.removeEventListener('pageshow', resetRedirect)
  }, [])

  async function signIn() {
    onStart()
    setSignInState('pending')

    try {
      await auth.signIn()
    } catch {
      setSignInState('failed')
    }
  }

  return (
    <>
      {!emailConfirmed && (
        <Button
          variant="ghost"
          size="compact"
          className="max-w-full"
          disabled={sending || signInState === 'pending'}
          onClick={() => void signIn()}
        >
          <img
            className="h-auto min-w-0"
            src={googleSignInArtwork}
            width={180}
            height={40}
            alt="Sign in with Google"
          />
        </Button>
      )}

      {signInState === 'pending' && (
        <p role="status">Opening Google sign-in…</p>
      )}

      {signInState === 'failed' && (
        <p role="alert">Could not start sign-in. Try again.</p>
      )}

      {requestEmailLink && (
        <EmailLinkForm
          requestLink={async (email) => {
            onStart()
            setSignInState(undefined)

            setSending(true)
            try {
              return await requestEmailLink(email)
            } finally {
              setSending(false)
            }
          }}
          disabled={signInState === 'pending'}
          presentation={emailPresentation}
          confirmation={emailConfirmation}
        />
      )}
    </>
  )
}
