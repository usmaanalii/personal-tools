import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App, { getPrototypeRoute } from './app/app'
import { takeAuthCallback } from './app/auth-callback'
import { getSupabaseConfig } from './app/supabase-config'
import './app/styles.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('The app root element was not found.')

const root = createRoot(rootElement)

if (getPrototypeRoute() === 'quran') {
  const incoming = takeAuthCallback()
  const redirectTo = new URL(
    `${import.meta.env.BASE_URL}quran/`,
    window.location.origin,
  ).href
  void import('./app/supabase-auth')
    .then(({ createSupabaseAuth }) => {
      const config = getSupabaseConfig()
      if (!config) return

      const auth = createSupabaseAuth({
        ...config,
        incoming,
        redirectTo,
        accountDeletionEnabled:
          import.meta.env.VITE_ACCOUNT_DELETION_ENABLED === 'true',
      })
      root.render(
        <StrictMode>
          <App auth={auth} />
        </StrictMode>,
      )
    })
    .catch(() => {
      // The reader is public and can still render when the auth module cannot start.
    })
}

root.render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Fixture for the first PR supersession check.

// Supersede the active baseline run.

// Supersede the active candidate run.
