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
import type { BookPage } from '../enrolment'
import { storedDraft, type Stored } from '../reading-drafts'
import { z } from 'zod'
import {
  questionSchema,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'

export const backend = 'https://book.example.test'
export const endpoint = `${backend}/rest/v1/prototype_hifz_pages`
export const account = '22600000-0000-4000-8000-000000000001'
export const draftEndpoint = `${backend}/rest/v1/prototype_hifz__drafts`
export const questions = `${backend}/rest/v1/prototype_quran_questions_recall__questions`

export const draftRequest = storedDraft.omit({ id: true, question_id: true })

export function createDraftStore() {
  return new Map<string, Stored>()
}

export function serveStudy(
  records: ReturnType<typeof createDraftStore>,
  failure?: StudyQuestion['word'] | 'lost',
) {
  const saved = new Map<string, StudyQuestion>()
  const attempts: StudyQuestion[] = []

  server.use(
    http.post(questions, async ({ request }) => {
      const item = questionSchema
        .extend({ user_id: z.literal(account) })
        .parse(await request.json())
      const source = [...records].find(([, row]) => row.id === item.id)

      if (
        !source ||
        request.headers.get('authorization') !== 'Bearer learner-token'
      )
        return HttpResponse.error()

      const [key, row] = source
      attempts.push(item)

      if (
        item.word === failure &&
        attempts.filter((attempt) => attempt.id === item.id).length === 1
      )
        return HttpResponse.error()

      if (saved.has(item.id)) return new HttpResponse(null, { status: 201 })

      records.set(key, { ...row, edits: null, question_id: item.id })
      saved.set(item.id, item)

      if (failure === 'lost') return HttpResponse.error()

      return new HttpResponse(null, { status: 201 })
    }),
    http.get(questions, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')

      return HttpResponse.json(
        [...saved.values()].filter((item) => id === `eq.${item.id}`),
      )
    }),
  )

  return { saved, attempts }
}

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

export function openBookForTwoLearners(first: BookPage, second: BookPage) {
  const other = '22600000-0000-4000-8000-000000000002'
  server.use(
    http.get(endpoint, ({ request }) => {
      const id = new URL(request.url).searchParams.get('user_id')
      const token = request.headers.get('authorization')

      if (id === `eq.${account}` && token === 'Bearer learner-token')
        return bookResponse([first])

      if (id === `eq.${other}` && token === 'Bearer other-token')
        return bookResponse([second])

      return new HttpResponse(null, { status: 403 })
    }),
  )

  const { user, switchAccount } = openBook()

  return { user, switchLearner: () => switchAccount(other, 'other-token') }
}

export function openBook(
  reading?: BookReading['edition'] | BookReading,
  cycleStart?: string,
  records = createDraftStore(),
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
    http.get(questions, () => HttpResponse.json([])),
    http.get(draftEndpoint, ({ request }) => {
      const owner = new URL(request.url).searchParams.get('user_id')

      return bookResponse(
        [...records.values()].filter((row) => owner === `eq.${row.user_id}`),
      )
    }),
    http.post(draftEndpoint, async ({ request }) => {
      const row = draftRequest.parse(await request.json())

      if (
        row.user_id !== account ||
        request.headers.get('authorization') !== 'Bearer learner-token'
      )
        return new HttpResponse(null, { status: 403 })

      const key = JSON.stringify({ ...row, edits: undefined })

      if (
        records.has(key) &&
        request.headers.get('prefer')?.includes('resolution=ignore-duplicates')
      )
        return HttpResponse.json([])

      if (records.get(key)?.question_id)
        return new HttpResponse(null, { status: 403 })

      const saved = {
        ...row,
        id: records.get(key)?.id ?? crypto.randomUUID(),
        question_id: null,
      }
      records.set(key, saved)

      return HttpResponse.json([saved])
    }),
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
