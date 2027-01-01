import { StrictMode } from 'react'
import { createPrototypeRoot } from './app/tool-recovery'
import App, { getPrototypeRoute } from './app/app'
import { takeAuthCallback } from './app/auth-callback'
import { getSupabaseConfig } from './app/supabase-config'
import { getPrototypeTool } from './app/prototype-home'
import {
  getSignInHref,
  getSignInReturn,
  rememberSignInReturn,
  takeSignInReturn,
} from './app/account-location'
import './app/styles.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('The app root element was not found.')

const root = createPrototypeRoot(rootElement)

window.navigation?.addEventListener('navigate', (event) => {
  const { destination, signal } = event

  if (
    destination.sameDocument ||
    !destination.url ||
    event.downloadRequest !== null
  )
    return

  const url = new URL(destination.url)

  if (url.origin !== window.location.origin || !getPrototypeTool(url.pathname))
    return

  // A 204 can leave the outgoing document in place without an abort event.
  const restorePage = () => {
    window.clearTimeout(timeout)
    rootElement.inert = false
  }

  const timeout = window.setTimeout(restorePage, 15_000)
  rootElement.inert = true
  signal.addEventListener('abort', restorePage, { once: true })
  window.addEventListener('pageshow', restorePage, { once: true, signal })
})

const route = getPrototypeRoute()
const incoming =
  route === 'quran-translation-grammar' ? takeAuthCallback() : undefined
const config = getSupabaseConfig()

if (config) {
  const pendingReturn =
    incoming && incoming.kind !== 'deletion' && takeSignInReturn()
  const redirectTo = new URL(
    `${import.meta.env.BASE_URL}quran-translation-grammar/`,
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

      if (
        import.meta.env.BASE_URL === '/' &&
        (await auth.tryPreviewSignIn(new URL(window.location.href)))
      )
        return

      const result = pendingReturn && (await auth.callback)

      if (pendingReturn && result === 'complete') {
        window.location.replace(pendingReturn)
        return
      }

      if (pendingReturn && result) {
        const origin = window.location.origin
        window.history.replaceState(
          window.history.state,
          '',
          getSignInHref(new URL(pendingReturn, origin)),
        )
      }

      const signInReturn =
        getPrototypeRoute() === 'sign-in'
          ? (getSignInReturn(window.location.search) ??
            import.meta.env.BASE_URL)
          : undefined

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
