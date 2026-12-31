import {
  act,
  renderHook,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { PrototypeLayout } from '../src/app/prototype-layout'
import { server } from '../src/test-server'
import { useHistory } from './history'
import Companion from './companion'
import { buildPlan } from '../src/features/recitation/recall'
import {
  finishRead,
  startClock,
  threshold,
  practicePages,
  pagePlan,
} from './recitations'

const owner = '26000000-0000-4000-8000-000000000002'
const plan = buildPlan(604, 'qul-1405h')
function read(start: number) {
  return finishRead(
    plan,
    'qul-1405h',
    plan.words.length - 1,
    ['112:1:1', '113:1:1'],
    {
      112: { at: 11000, complete: true },
      113: { at: 31000, complete: true },
      114: { at: 49000, complete: true },
    },
    startClock(start),
    start + 50000,
  )
}

it('splits a shared page by surah and recommends only repeated flags above the current limit in the latest four reads', () => {
  const sessions = [5, 4, 3, 2, 1].map((n) => read(n * 86400000))
  for (const [i, s] of sessions.entries())
    s.mistakes = i === 0 || i === 3 ? ['112:1:1', '113:1:1'] : ['113:1:1']
  expect(sessions[0]?.reads.map((r) => r.active_ms)).toEqual([
    11000, 20000, 19000,
  ])
  expect(practicePages(sessions, 112, 1, plan.pageOf)).toEqual([])
  expect(practicePages(sessions, 112, 0, plan.pageOf)).toMatchObject([
    { page: 604, flags: 2 },
  ])
  expect(practicePages(sessions, 113, 0, plan.pageOf)).toMatchObject([
    { page: 604, flags: 4 },
  ])
  expect(practicePages(sessions, 114, 0, plan.pageOf)).toEqual([])
  expect(pagePlan(112, 604, 'qul-1405h')?.passage).toEqual({
    surah: 112,
    fromAyah: 1,
    toAyah: 4,
  })
  expect(
    threshold(
      [
        { surah: 0, threshold: 2 },
        { surah: 112, threshold: null },
      ],
      112,
    ),
  ).toBe(2)
})

it('loads private history, resyncs a failed per-surah rule and applies it to existing reads', async () => {
  const backend = 'https://companion.example.test'
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  onTestFinished(() => {
    vi.unstubAllEnvs()
    localStorage.clear()
  })
  const url = `${backend}/rest/v1/prototype_hifdh_companion__`
  const sessions = [read(86400000), read(0)].map((s) => ({
    ...s,
    mistakes: ['112:1:1'],
  }))
  const writes: unknown[] = []
  server.use(
    http.get(`${url}sessions`, ({ request }) => {
      expect(request.headers.get('authorization')).toBe('Bearer learner-token')
      expect(new URL(request.url).searchParams.get('user_id')).toBe(
        `eq.${owner}`,
      )
      return HttpResponse.json(sessions)
    }),
    http.get(`${url}thresholds`, () =>
      HttpResponse.json([{ surah: 0, threshold: 3 }]),
    ),
    http.post(`${url}thresholds`, async ({ request }) => {
      writes.push(await request.json())
      return new HttpResponse(null, { status: writes.length === 1 ? 503 : 201 })
    }),
  )
  const user = userEvent.setup()
  render(
    <PrototypeLayout
      session={{
        status: 'authenticated',
        identity: { id: owner, label: 'Reader' },
      }}
      getAccessToken={async () => 'learner-token'}
    >
      <Companion />
    </PrototypeLayout>,
  )
  const tap = async (name: string) =>
    user.click(screen.getByRole('button', { name }))
  await tap('History & flags')
  const first = (await screen.findAllByRole('button', { name: /Al-Ikhlas/ }))[0]
  if (!first) throw new Error('No history')
  await user.click(first)
  await tap('Flag above 3')
  await user.click(screen.getByLabelText('Set a custom threshold'))
  const input = screen.getByLabelText('Flag a page above')
  await user.clear(input)
  await user.type(input, '0')
  await tap('Save rule')
  expect(await screen.findByRole('alert')).toHaveTextContent('not fully synced')
  await tap('Retry')
  await waitFor(() => expect(writes).toHaveLength(2))
  expect(writes[1]).toEqual({ user_id: owner, surah: 112, threshold: 0 })
  expect(screen.getByText('Flagged')).toBeVisible()
  await tap('Pages to practise')
  expect(
    screen.getByRole('button', { name: 'Practise page 604' }),
  ).toBeVisible()
})

it('persists the latest confirmation even when the initial session save is still in flight', async () => {
  const backend = 'https://history.example.test'
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  const key = `hifdh-companion:history:${owner}`
  const session = read(1)
  const corrected = { ...session, mistakes: session.hints }
  const writes: unknown[] = []
  const hold = Promise.withResolvers<void>()
  onTestFinished(() => {
    hold.resolve()
    vi.unstubAllEnvs()
    localStorage.removeItem(key)
  })
  const url = `${backend}/rest/v1/prototype_hifdh_companion__`
  server.use(
    http.get(`${url}sessions`, () => HttpResponse.json([])),
    http.get(`${url}thresholds`, () => HttpResponse.json([])),
    http.post(`${url}sessions`, async ({ request }) => {
      expect(request.headers.get('prefer')).toContain(
        'resolution=merge-duplicates',
      )
      writes.push(await request.json())
      if (writes.length === 1) await hold.promise
      return new HttpResponse(null, { status: 201 })
    }),
  )
  const token = async () => 'learner-token'
  const { result } = renderHook(() => useHistory(owner), {
    wrapper: ({ children }) => (
      <PrototypeLayout
        session={{
          status: 'authenticated',
          identity: { id: owner, label: 'Reader' },
        }}
        getAccessToken={token}
      >
        {children}
      </PrototypeLayout>
    ),
  })
  act(() => result.current.save(session))
  await waitFor(() => expect(writes).toHaveLength(1))
  act(() => result.current.save(corrected))
  expect(localStorage.getItem(key)).toContain(
    '"mistakes":["112:1:1","113:1:1"]',
  )
  hold.resolve()
  await waitFor(() => expect(localStorage.getItem(key)).toBeNull())
  expect(writes).toEqual([
    { ...session, user_id: owner },
    { ...corrected, user_id: owner },
  ])
  expect(result.current.sessions).toEqual([corrected])
})
