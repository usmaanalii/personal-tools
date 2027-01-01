import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onTestFinished, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../src/test-server'
import App from '../../src/app/app'
// Load the lazy route before the first UI query starts its timeout on cold CI workers.
import '../quran-questions-recall-page'

export const accountId = '6a494025-4f10-43a2-863a-0d1bbbdb39cb'
const backend = 'https://study.example.test'
export const questions = `${backend}/rest/v1/prototype_quran_questions_recall__questions`

export async function openStudyTool(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  await user.click(await screen.findByRole('button', { name: 'Page menu' }))
  await user.click(screen.getByRole('button', { name }))
}

export async function openQuestionTools(
  user: ReturnType<typeof userEvent.setup>,
  view: Pick<typeof screen, 'findByRole'> = screen,
) {
  await user.click(
    await view.findByRole('button', { name: 'Study tools', expanded: false }),
  )
}

export function deferChapterRequest() {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(HttpResponse.error()))

  server.use(
    http.get(
      `${backend}/functions/v1/quran-reader/v3/chapters`,
      () => pending.promise,
    ),
  )

  return pending
}

export function renderQuranQuestionsRecallPage(
  url: string,
  edition?: import('../../src/features/mushaf/mushaf-source').MushafSource['edition'],
  learnerId = accountId,
) {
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
          ...(edition && {
            reading: {
              load: async () => ({ edition, layout: 'strict' }),
              save: async () => {},
            },
          }),
          observeSession(listener) {
            listener({
              status: 'authenticated',
              identity: { id: learnerId, label: 'Learner' },
            })

            return () => {}
          },
          getAccountAccessToken: async () => 'account-token',
          signIn: async () => {},
          signOut: async () => {},
        }}
      />,
    ),
  }
}
