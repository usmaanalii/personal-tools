import { execFileSync } from 'node:child_process'

// Vercel builds this app as the project root. Only opted-in Git previews
// should mount the separate Workset build alongside it.
const {
  VERCEL_ENV,
  VITE_WORKSET_SUPABASE_URL,
  VITE_WORKSET_SUPABASE_PUBLISHABLE_KEY,
} = process.env
if (
  VERCEL_ENV === 'preview' &&
  (VITE_WORKSET_SUPABASE_URL || VITE_WORKSET_SUPABASE_PUBLISHABLE_KEY)
) {
  if (!VITE_WORKSET_SUPABASE_URL || !VITE_WORKSET_SUPABASE_PUBLISHABLE_KEY)
    throw new Error('Both Workset public Supabase settings are required.')
  execFileSync('pnpm', ['--filter', 'workset', 'build:vercel'], {
    stdio: 'inherit',
  })
}
