import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App, { getPrototypeRoute } from './app/app'
import { takeAuthCallback } from './app/auth-callback'
import { getSupabaseConfig } from './app/supabase-config'
import {
  getAccountReturn,
  rememberSignInReturn,
  takeSignInReturn,
} from './app/account-location'
import './app/styles.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('The app root element was not found.')

const root = createRoot(rootElement)

const route = getPrototypeRoute()
const incoming = route === 'quran' ? takeAuthCallback() : undefined
const config = getSupabaseConfig()

if (config) {
  const pendingReturn =
    incoming && incoming.kind !== 'deletion' ? takeSignInReturn() : undefined
  const signInReturn =
    route === 'sign-in'
      ? (getAccountReturn(window.location.search)?.href ??
        import.meta.env.BASE_URL)
      : undefined
  const redirectTo = new URL(
    `${import.meta.env.BASE_URL}quran/`,
    window.location.origin,
  ).href
  void import('./app/supabase-auth')
    .then(async ({ createSupabaseAuth }) => {
      const auth = createSupabaseAuth({
        ...config,
        incoming: incoming ?? null,
        redirectTo,
        accountDeletionEnabled:
          import.meta.env.VITE_ACCOUNT_DELETION_ENABLED === 'true',
      })

      if (pendingReturn && (await auth.callback) === 'complete') {
        window.location.replace(pendingReturn)
        return
      }

      root.render(
        <StrictMode>
          <App
            auth={{
              ...auth,
              signIn() {
                rememberSignInReturn(signInReturn)
                return auth.signIn()
              },
              requestEmailLink(email) {
                rememberSignInReturn(signInReturn)
                return auth.requestEmailLink(email)
              },
            }}
          />
        </StrictMode>,
      )
    })
    .catch(() => {
      root.render(
        <StrictMode>
          <App />
        </StrictMode>,
      )
    })
}

root.render(
  <StrictMode>
    <App authLoading={Boolean(config)} />
  </StrictMode>,
)
