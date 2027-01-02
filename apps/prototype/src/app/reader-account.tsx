import { type ComponentProps, useEffect, useRef, useState } from 'react'
import type { DeletionVerificationFailure } from '@scratch-pages/api-contracts/account-deletion'
import type {
  Auth,
  CallbackResult,
  EmailLinkAuth,
  Session,
} from '@scratch-pages/auth'
import {
  AccountDeletionDialog,
  type AccountDeletion,
  Button,
  type EmailLinkForm,
} from '@scratch-pages/ui'
import { SignInActions } from '@scratch-pages/ui/sign-in-actions'

type VerificationFailure = DeletionVerificationFailure | 'session-required'

export type DeletionCallbackResult =
  | {
      readonly status: 'verified'
      readonly intent: string
      readonly accountId: string
    }
  | { readonly status: VerificationFailure }

const verificationErrors: Readonly<Record<VerificationFailure, string>> = {
  'session-required':
    'Open this link in the browser where you requested it. If you signed out, sign in and request a new link.',
  invalid:
    'This deletion link is invalid or expired. Request a new link from your account.',
  unavailable:
    'We couldn’t verify this deletion link. Request a new link from your account later.',
  'rate-limited':
    'Too many verification attempts. Wait before requesting a new link from your account.',
}

type ActionStatus = 'pending' | 'failed'

export type ReaderAuth = Auth & {
  readonly reading?: ReturnType<
    typeof import('./supabase-auth').createSupabaseAuth
  >['reading']
  readonly getAccountAccessToken?: (accountId: string) => Promise<string>
  readonly callback?: Promise<CallbackResult> | undefined
  readonly requestEmailLink?: EmailLinkAuth['requestEmailLink'] | undefined
  readonly deletion?: AccountDeletion | undefined
  readonly deletionCallback?: Promise<DeletionCallbackResult> | undefined
}

export function ReaderAccount({
  auth,
  session,
  presentation = 'callback',
  emailConfirmation,
  emailConfirmed = false,
}: {
  readonly auth: ReaderAuth
  readonly session: Session | undefined
  readonly presentation?: 'callback' | 'sign-in' | 'profile'
  readonly emailConfirmation?: ComponentProps<
    typeof EmailLinkForm
  >['confirmation']
  readonly emailConfirmed?: boolean
}) {
  const { callback, deletionCallback } = auth
  const profile = presentation === 'profile'
  const [deletionReturn, setDeletionReturn] = useState<
    DeletionCallbackResult | 'pending' | undefined
  >(deletionCallback ? 'pending' : undefined)
  const [deleted, setDeleted] = useState(false)
  const deletedMessage = useRef<HTMLParagraphElement>(null)
  const [callbackState, setCallbackState] = useState<
    CallbackResult | 'pending' | undefined
  >(callback ? 'pending' : undefined)
  useEffect(() => {
    let active = true
    void deletionCallback?.then((result) => {
      if (active) setDeletionReturn(result)
    })
    return () => {
      active = false
    }
  }, [deletionCallback])
  useEffect(() => {
    if (deleted) deletedMessage.current?.focus()
  }, [deleted])
  useEffect(() => {
    let active = true
    void callback?.then((result) => {
      if (active) setCallbackState(result)
    })
    return () => {
      active = false
    }
  }, [callback])

  return (
    <section
      aria-label={profile ? 'Account' : 'Reader account'}
      className={
        emailConfirmation ? undefined : 'bg-ui-surface text-ui-foreground'
      }
    >
      <div
        className={
          emailConfirmation || profile
            ? undefined
            : 'mx-auto max-w-3xl px-3 py-3 sm:px-8'
        }
      >
        {session?.status === 'authenticated' && callbackState !== 'pending' && (
          <>
            {!profile && (
              <p className="m-0 wrap-anywhere">{session.identity.label}</p>
            )}

            {profile && (
              <h2 className="mt-0 mb-2 border-0 border-t border-solid border-[#bdd6ce] pt-5 font-serif text-3xl">
                Account
              </h2>
            )}

            <SignedInActions
              profile={profile}
              key={session.identity.id}
              onSignOut={() => {
                setCallbackState(undefined)

                return auth.signOut()
              }}
            >
              {(pending) =>
                auth.deletion &&
                deletionReturn !== 'pending' && (
                  <div
                    className={
                      profile
                        ? 'mt-1 border-0 border-t border-solid border-[#ceded9] pt-1 [&>button]:max-w-full [&>button]:gap-4 [&>button]:px-1 [&>button]:text-ui-error [&>button]:font-medium'
                        : undefined
                    }
                  >
                    <AccountDeletionDialog
                      triggerIcon={profile ? 'delete' : undefined}
                      identity={session.identity}
                      deletion={auth.deletion}
                      verifiedIntent={
                        deletionReturn?.status === 'verified' &&
                        deletionReturn.accountId === session.identity.id
                          ? deletionReturn.intent
                          : undefined
                      }
                      onDismiss={() => setDeletionReturn(undefined)}
                      onDeleted={() => {
                        setDeletionReturn(undefined)
                        setDeleted(true)
                      }}
                      disabled={pending}
                    />
                  </div>
                )
              }
            </SignedInActions>
          </>
        )}

        {deletionReturn === 'pending' && (
          <p role="status">Verifying account deletion link…</p>
        )}

        {deletionReturn &&
          deletionReturn !== 'pending' &&
          deletionReturn.status !== 'verified' && (
            <p role="alert">{verificationErrors[deletionReturn.status]}</p>
          )}

        {deleted && (
          <p role="status" tabIndex={-1} ref={deletedMessage}>
            Account deleted.
          </p>
        )}

        {callbackState === 'pending' && <p role="status">Finishing sign-in…</p>}

        {callbackState === 'cancelled' && (
          <p role="status">Sign-in was cancelled.</p>
        )}

        {callbackState === 'failed' && (
          <p role="alert">Could not finish sign-in. Try again.</p>
        )}

        {callbackState === 'link-expired' && (
          <p role="alert">
            This sign-in link is invalid or expired. Request a new link.
          </p>
        )}

        {session?.status === 'guest' && callbackState !== 'pending' && (
          <SignInActions
            auth={auth}
            emailPresentation={
              presentation === 'sign-in' ? 'inline' : 'disclosure'
            }
            emailConfirmed={emailConfirmed}
            emailConfirmation={emailConfirmation}
            onStart={() => setCallbackState(undefined)}
          />
        )}
      </div>
    </section>
  )
}

function SignedInActions({
  profile,
  onSignOut,
  children,
}: {
  readonly profile: boolean
  readonly onSignOut: Auth['signOut']
  readonly children: (pending: boolean) => React.ReactNode
}) {
  const [status, setStatus] = useState<ActionStatus>()
  const pending = status === 'pending'

  async function signOut() {
    setStatus('pending')

    try {
      await onSignOut()
      setStatus(undefined)
    } catch {
      setStatus('failed')
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="compact"
        icon="signOut"
        className={
          profile
            ? 'max-w-full gap-4! px-1! text-base! font-medium! text-ui-foreground!'
            : ''
        }
        disabled={pending}
        onClick={() => void signOut()}
      >
        Sign out
      </Button>

      {children(pending)}

      {pending && <p role="status">Signing out…</p>}

      {status === 'failed' && (
        <p role="alert">Could not sign out. Try again.</p>
      )}
    </>
  )
}
