// Preload the lazy route so its module compilation is outside DOM assertion timeouts.
import '../recitation-book'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { onTestFinished, vi } from 'vitest'
import App from '@prototype/src/app/app'
import type { ReaderAuth } from '@prototype/src/app/reader-account'
import { server } from '@prototype/src/test-server'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import pageTwo from '@prototype/public/qul-1405h/p2.json'
import secondEditionPage from '@prototype/public/qul/p2.json'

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

type BookReading = Awaited<
  ReturnType<NonNullable<ReaderAuth['reading']>['load']>
>

export function setToday(date: string) {
  vi.setSystemTime(new Date(`${date}T12:00:00`))
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

export function openBook(
  reading?: BookReading['edition'] | BookReading,
  cycleStart?: string,
) {
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}hifz-revision-planner/`,
  )
  onTestFinished(() => {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('hifz:')) sessionStorage.removeItem(key)
    }
    vi.unstubAllEnvs()
    window.history.replaceState({}, '', '/')
  })

  server.use(
    http.get(getQulAssetUrl('p2.json'), () => HttpResponse.json(pageTwo)),
    http.get(getQulAssetUrl('p2.json', 'qul'), () =>
      HttpResponse.json(secondEditionPage),
    ),
  )

  function signedInBook(id: string, token: string) {
    server.use(
      http.get(`${backend}/auth/v1/user`, ({ request }) => {
        if (request.headers.get('authorization') !== `Bearer ${token}`)
          return new HttpResponse(null, { status: 401 })

        return HttpResponse.json({
          id,
          user_metadata: {
            hifz_cycle_start: id === account ? cycleStart : undefined,
          },
        })
      }),
    )

    return (
      <App
        auth={{
          ...(reading && {
            reading: {
              load: async () =>
                typeof reading === 'string'
                  ? { edition: reading, layout: 'strict' }
                  : reading,
              save: async () => {},
            },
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
