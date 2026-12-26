import type { Metadata } from 'next'
import { AccountControls } from '../../components/account-controls'
import { getAccountReturn, getSignInError } from '../auth/account-location'
import { isAuthConfigured } from '../auth/provider'
import { getPageSession } from '../auth/session'

export const metadata: Metadata = { title: 'Sign in — Personal Tools' }

export default async function SignInPage({
  searchParams,
}: PageProps<'/sign-in'>) {
  const [session, { auth, returnTo }] = await Promise.all([
    getPageSession(),
    searchParams,
  ])
  const callback = getSignInError(auth)

  return (
    <main className="mx-auto max-w-md px-6 py-10">
      <h1 className="m-0 text-3xl font-bold">Sign in</h1>

      {isAuthConfigured() ? (
        <>
          <p className="text-ui-muted">
            Use Google or request a sign-in link by email. If sign-ups are
            enabled, either option can create an account.
          </p>

          <AccountControls
            session={session}
            callback={callback}
            returnTo={getAccountReturn(returnTo) ?? '/'}
          />
        </>
      ) : (
        <p role="status">Sign-in is currently unavailable.</p>
      )}

      <a
        href="/"
        className="inline-flex min-h-11 items-center text-ui-primary underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus"
      >
        Back to connection lab
      </a>
    </main>
  )
}
