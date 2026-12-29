// @vitest-environment-options {"url":"https://personal-tools-preview-git-test-usyyys-projects.vercel.app/"}
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from './test-server'

it('checks the QA branch registration on startup and keeps the homepage available when registration is denied', async ({
  onTestFinished,
}) => {
  const qa = 'https://bponobzvbmaxxawybiac.supabase.co'
  const root = document.createElement('div')
  root.id = 'root'
  document.body.append(root)
  vi.stubEnv('VITE_SUPABASE_URL', qa)
  onTestFinished(() => {
    vi.unstubAllEnvs()
    root.remove()
  })

  const check = vi.fn()
  server.use(
    http.options(`${qa}/functions/v1/quran-reader/v3/chapters`, () => {
      check()
      return new HttpResponse(null, { status: 403 })
    }),
  )

  await import('./main')

  await vi.waitFor(() => expect(check).toHaveBeenCalledOnce(), {
    timeout: 3000,
  })
  await vi.waitFor(() => expect(root.querySelector('h1')).toBeInTheDocument())
})
