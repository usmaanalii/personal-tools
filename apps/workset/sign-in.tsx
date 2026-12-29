import { Button } from '@scratch-pages/ui'
import { useState, type ReactNode } from 'react'
import type { Root } from 'react-dom/client'
import { createOwnerClient } from './owner.ts'

type Client = ReturnType<typeof createOwnerClient>

function SignIn({
  client,
  denied,
  mark,
}: {
  client: Client
  denied: boolean
  mark: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(form: HTMLFormElement) {
    const values = new FormData(form)
    setError('')
    setBusy(true)
    try {
      if (denied) await client.signOut()
      else
        await client.signIn(
          String(values.get('email')).trim(),
          String(values.get('password')),
        )
      location.reload()
    } catch {
      setError(
        denied
          ? 'Could not sign out. Try again.'
          : 'Could not sign in. Check your email, password and connection.',
      )
      setBusy(false)
    }
  }
  return (
    <main className="mx-auto max-w-md px-5 pt-[12vh]">
      <div className="mb-7 flex items-center gap-2.5 text-2xl font-[1000] tracking-tight text-action uppercase">
        <span className="grid size-10 place-items-center rounded-xl bg-brand text-white">
          {mark}
        </span>
        Workset
      </div>

      <form
        className="panel grid gap-5 p-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(event.currentTarget)
        }}
      >
        <h1 className="text-2xl font-extrabold">
          {denied ? 'Owner access required' : 'Sign in to your training log'}
        </h1>

        {denied ? (
          <p>This account doesn’t have access to the workout archive.</p>
        ) : (
          <>
            <label className="log-field">
              <span className="log-label">Email</span>

              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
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
          </>
        )}

        {error && (
          <p className="text-sm text-action-dark" role="alert">
            {error}
          </p>
        )}

        <Button className="button primary" type="submit" disabled={busy}>
          {denied ? 'Switch account' : busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </main>
  )
}

export async function authorize(root: Root, mark: ReactNode) {
  const client = createOwnerClient(
    import.meta.env['VITE_WORKSET_SUPABASE_URL'],
    import.meta.env['VITE_WORKSET_SUPABASE_PUBLISHABLE_KEY'],
  )
  const access = await client.open()
  if (typeof access !== 'string') return access
  root.render(
    <SignIn mark={mark} client={client} denied={access === 'denied'} />,
  )
  return null
}
