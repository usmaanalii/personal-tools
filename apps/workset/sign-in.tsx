import { type CallbackResult, takeAuthCallback } from '@scratch-pages/auth'
import { Button } from '@scratch-pages/ui'
import { SignInActions } from '@scratch-pages/ui/sign-in-actions'
import { type ReactNode, useEffect, useState } from 'react'
import type { Root } from 'react-dom/client'
import { createOwnerClient } from './owner.ts'

type Client = ReturnType<typeof createOwnerClient>
type Failure = Exclude<CallbackResult, 'complete'>

const messages = {
  cancelled: 'Sign-in was cancelled.',
  'link-expired':
    'This sign-in link is invalid or expired. Request a new link.',
  failed:
    'Could not finish sign-in. Request a new link and open it in the browser where you requested it.',
} satisfies Record<Failure, string>

function SwitchAccount({ client }: { client: Client }) {
  const [failed, setFailed] = useState(false)
  async function switchAccount() {
    try {
      await client.signOut()
      location.reload()
    } catch {
      setFailed(true)
    }
  }
  return (
    <>
      <h1 className="text-2xl font-extrabold">Owner access required</h1>

      <p className="my-4">
        This account doesn’t have access to the workout archive. Sign in with
        the email linked to Workset.
      </p>

      {failed && <p role="alert">Could not sign out. Try again.</p>}

      <Button
        className="button primary w-full"
        onClick={() => void switchAccount()}
      >
        Switch account
      </Button>
    </>
  )
}

function PasswordForm({ client }: { client: Client }) {
  const [phase, setPhase] = useState<'ready' | 'pending' | 'failed'>('ready')
  async function submit(form: HTMLFormElement) {
    const values = new FormData(form)
    setPhase('pending')
    try {
      await client.signInWithPassword(
        String(values.get('email')).trim(),
        String(values.get('password')),
      )
    } catch {
      setPhase('failed')
    }
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void submit(event.currentTarget)
      }}
    >
      <label className="log-field">
        <span className="log-label">Email address</span>

        <input name="email" type="email" autoComplete="username" required />
      </label>

      <label className="log-field">
        <span className="log-label">Password</span>

        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>

      {phase === 'failed' && (
        <p role="alert">
          Could not sign in. Check your email, password and connection.
        </p>
      )}

      <Button
        className="button primary"
        type="submit"
        disabled={phase === 'pending'}
      >
        Sign in
      </Button>
    </form>
  )
}

export function SignIn({
  client,
  failure,
}: {
  client: Client
  failure?: Failure | undefined
}) {
  const [confirmed, setConfirmed] = useState(false)
  const [password, setPassword] = useState(false)
  const [problem, setProblem] = useState(failure)
  useEffect(() => client.onSignIn(() => location.reload()), [client])
  return (
    <>
      {!confirmed && (
        <h1 className="mb-5 text-2xl font-extrabold">
          Sign in to your training log
        </h1>
      )}

      {problem && (
        <p
          role={problem === 'cancelled' ? 'status' : 'alert'}
          className="mb-4 text-sm text-action-dark"
        >
          {messages[problem]}
        </p>
      )}

      {password ? (
        <PasswordForm client={client} />
      ) : (
        <SignInActions
          auth={client}
          emailPresentation="inline"
          emailConfirmed={confirmed}
          emailConfirmation={{ onChange: setConfirmed }}
          onStart={() => setProblem(undefined)}
        />
      )}

      {!confirmed && (
        <Button
          variant="ghost"
          className="mt-2 w-full text-sm"
          onClick={() => {
            setProblem(undefined)
            setPassword(!password)
          }}
        >
          {password ? 'Use email link or Google' : 'Use a password instead'}
        </Button>
      )}
    </>
  )
}

export async function authorize(root: Root, mark: ReactNode) {
  const callback = takeAuthCallback()
  const client = createOwnerClient(
    import.meta.env['VITE_WORKSET_SUPABASE_URL'],
    import.meta.env['VITE_WORKSET_SUPABASE_PUBLISHABLE_KEY'],
  )
  const result = callback ? await client.finish(callback) : undefined
  const failure = result === 'complete' ? undefined : result
  const access = failure ? 'signed-out' : await client.open()
  if (typeof access !== 'string') return access
  root.render(
    <main className="workset-access mx-auto max-w-md px-5 pt-[clamp(2rem,9vh,6rem)] pb-6">
      <div className="mb-6 flex items-center gap-2.5 text-2xl font-[1000] tracking-tight text-action uppercase">
        <span className="grid size-10 place-items-center rounded-xl bg-brand text-white">
          {mark}
        </span>
        Workset
      </div>

      <div className="panel p-5">
        {access === 'denied' ? (
          <SwitchAccount client={client} />
        ) : (
          <SignIn client={client} failure={failure} />
        )}
      </div>
    </main>,
  )
  return null
}
