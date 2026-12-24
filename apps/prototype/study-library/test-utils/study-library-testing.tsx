import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onTestFinished, vi } from 'vitest'
import App from '../../src/app/app'

export const accountId = '6a494025-4f10-43a2-863a-0d1bbbdb39cb'
const backend = 'https://study.example.test'
export const questions = `${backend}/rest/v1/prototype_study_questions`

export function renderStudyLibraryPage(url: string) {
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  window.history.replaceState({}, '', url)
  onTestFinished(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    window.history.replaceState({}, '', '/')
  })

  return {
    user: userEvent.setup(),
    ...render(
      <App
        auth={{
          observeSession(listener) {
            listener({
              status: 'authenticated',
              identity: { id: accountId, label: 'Learner' },
            })

            return () => {}
          },
          getVocabularyAccessToken: async () => 'account-token',
          signIn: async () => {},
          signOut: async () => {},
        }}
      />,
    ),
  }
}
