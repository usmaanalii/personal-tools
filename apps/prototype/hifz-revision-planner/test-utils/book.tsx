import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { onTestFinished, vi } from 'vitest'
import App from '@prototype/src/app/app'
import { server } from '@prototype/src/test-server'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import pageTwo from '@prototype/public/qul-1405h/p2.json'

export const backend = 'https://book.example.test'
export const endpoint = `${backend}/rest/v1/prototype_hifz_pages`
export const account = '22600000-0000-4000-8000-000000000001'

export function setupPreviewFonts() {
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
}

export function bookResponse(records: readonly unknown[]) {
  const count = records.length

  return HttpResponse.json(records, {
    headers: { 'Content-Range': count ? `0-${count - 1}/${count}` : '*/0' },
  })
}

export function setToday(date: string) {
  vi.setSystemTime(new Date(`${date}T12:00:00`))
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

export function openBook(
  edition?: import('../../src/features/mushaf/mushaf-source').MushafSource['edition'],
) {
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}hifz-revision-planner/`,
  )
  onTestFinished(() => {
    vi.unstubAllEnvs()
    window.history.replaceState({}, '', '/')
  })

  server.use(
    http.get(getQulAssetUrl('p2.json'), () => HttpResponse.json(pageTwo)),
  )

  function signedInBook(id: string, token: string) {
    return (
      <App
        auth={{
          ...(edition && {
            reading: { load: async () => edition, save: async () => {} },
          }),
          observeSession(listener) {
            listener({
              status: 'authenticated',
              identity: { id, label: 'Learner' },
            })

            return () => {}
          },
          getAccountAccessToken: async () => token,
          signIn: async () => {},
          signOut: async () => {},
        }}
      />
    )
  }

  const book = render(signedInBook(account, 'learner-token'))

  return {
    user: userEvent.setup(),
    ...book,
    switchAccount: (id: string, token: string) =>
      book.rerender(signedInBook(id, token)),
  }
}
