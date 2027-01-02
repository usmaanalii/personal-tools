import {
  act,
  renderHook,
  render,
  screen,
  waitFor,
  within,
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
  recitation,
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

it('shows the start time to the minute in history and to the second in session review', async () => {
  const start = new Date(2026, 11, 31, 17, 41, 51)
  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(
    key,
    JSON.stringify({ sessions: [read(start.getTime())], rules: [] }),
  )

  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)

  await user.click(screen.getByRole('button', { name: 'History & flags' }))

  const row = screen.getByRole('button', { name: /الإخلاص/ })
  expect(row).toHaveTextContent('5:41 PM')
  expect(row).toHaveTextContent('50s')

  await user.click(row)

  expect(screen.getByText('5:41:51 PM')).toBeVisible()
})

it('dates the start and end of an older overnight read without inventing sessions', async () => {
  const start = new Date(2027, 0, 1, 23, 59, 30)
  const session = read(start.getTime())
  const reads = session.reads.map((item) => ({ ...item, sittings: undefined }))
  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(
    key,
    JSON.stringify({ sessions: [{ ...session, reads }], rules: [] }),
  )

  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)

  await user.click(screen.getByRole('button', { name: 'History & flags' }))

  const row = screen.getByRole('button', { name: /الإخلاص/ })
  expect(row).toHaveTextContent('1–2 Jan')

  await user.click(row)

  expect(screen.getByText('1 Jan · 11:59:30 PM')).toBeVisible()
  expect(screen.getByText('2 Jan · 12:00:20 AM')).toBeVisible()
  expect(screen.queryByText(/sessions over/)).not.toBeInTheDocument()
})

it('pairs each Arabic surah name with its own aayah in a partial cross-surah read', async () => {
  const session = finishRead(
    plan,
    'qul-1405h',
    plan.words.indexOf('113:3:1'),
    [],
    { 112: { at: 11000, complete: true } },
    startClock(0),
    29000,
  )

  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(key, JSON.stringify({ sessions: [session], rules: [] }))
  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)

  await user.click(screen.getByRole('button', { name: 'History & flags' }))

  const row = screen.getByRole('button', { name: /29s Partial read/ })
  expect(row).toHaveTextContent('الإخلاص (١) – الفلق (٣)')
})

it('shows Arabic aayah numbers only for partial reads alongside the Arabic surah names', async () => {
  const partial = finishRead(plan, 'qul-1405h', 1, [], {}, startClock(0), 3000)
  const passage = buildPlan(
    { surah: 33, fromAyah: 36, toAyah: 73 },
    'qul-1405h',
  )

  const range = finishRead(
    passage,
    'qul-1405h',
    passage.words.indexOf('33:40:1'),
    [],
    {},
    startClock(65000),
    75000,
  )

  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(
    key,
    JSON.stringify({ sessions: [range, partial, read(10000)], rules: [] }),
  )

  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)

  await user.click(screen.getByRole('button', { name: 'History & flags' }))

  expect(
    screen.getByRole('button', { name: /الإخلاص .*3s/ }),
  ).toHaveTextContent('(١)')
  expect(
    screen.getByRole('button', { name: /الأحزاب .*10s/ }),
  ).toHaveTextContent('(٣٦–٤٠)')
  expect(
    screen.getByRole('button', { name: /الإخلاص – الناس .*50s/ }),
  ).not.toHaveTextContent(/[٠-٩]/)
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
  const first = (await screen.findAllByRole('button', { name: /الإخلاص/ }))[0]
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

it('persists the latest exclusion even when the initial session save is still in flight', async () => {
  const backend = 'https://history.example.test'
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  const key = `hifdh-companion:history:${owner}`
  const session = read(1)
  const corrected = { ...session, mistakes: [] }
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
  expect(localStorage.getItem(key)).toContain('"mistakes":[]')
  hold.resolve()
  await waitFor(() => expect(localStorage.getItem(key)).toBeNull())
  expect(writes).toEqual([
    { ...session, user_id: owner },
    { ...corrected, user_id: owner },
  ])
  expect(result.current.sessions).toEqual([corrected])
})

it('confirms a whole session, supports Undo, and restores comparisons and repeated flags after reopening', async () => {
  const user = userEvent.setup()
  const sessions = [3, 2, 1].map((day) => {
    const session = read(day * 86400000)
    session.active_ms = day * 10000
    session.mistakes = day > 1 ? ['112:1:1'] : []
    return session
  })
  localStorage.setItem(
    'hifdh-companion:history:guest',
    JSON.stringify({ sessions, rules: [{ surah: 112, threshold: 0 }] }),
  )
  onTestFinished(() => localStorage.clear())
  const page = render(<Companion />)
  const tap = async (name: string | RegExp) =>
    user.click(screen.getByRole('button', { name }))
  async function confirmDelete() {
    await tap('Delete recitation')
    const dialog = screen.getByRole('dialog', {
      name: 'Delete this recitation?',
    })
    expect(dialog).toHaveTextContent('all 3 surahs')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
  }

  await tap('History & flags')
  await tap(/20s Full surah/)
  await tap('Delete recitation')
  await tap('Cancel')
  expect(screen.getByRole('heading', { name: 'Session review' })).toBeVisible()
  await confirmDelete()
  expect(screen.queryByRole('button', { name: /20s Full surah/ })).toBeNull()
  await tap('Undo')
  await tap(/20s Full surah/)
  await confirmDelete()
  await tap(/30s Full surah/)
  expect(screen.getByRole('row', { name: 'Mistakes 1 0 1 more' })).toBeVisible()
  await tap('Pages to practise')
  expect(screen.getByText(/No pages have repeated flags/)).toBeVisible()
  page.unmount()

  render(<Companion />)
  await tap('History & flags')
  await tap('Deleted (1)')
  expect(screen.getByText('Al-Ikhlas – An-Nas')).toBeVisible()
  await tap('Restore')
  expect(screen.getByText('Recitation restored.')).toBeVisible()
  await tap(/30s Full surah/)
  expect(screen.getByRole('row', { name: 'Mistakes 1 1 Same' })).toBeVisible()
  await tap('Pages to practise')
  expect(screen.getByText('Page 604 · 2 flags')).toBeVisible()
})

it('queues account-scoped status updates, preserves a quick Undo during sync and excludes previously deleted reads', async () => {
  const backend = 'https://deletions.example.test'
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  const key = `hifdh-companion:history:${owner}`
  const endpoint = `${backend}/rest/v1/prototype_hifdh_companion__`
  const active = read(1000)
  const deleted = { ...read(0), deleted_at: new Date().toISOString() }
  const hold = Promise.withResolvers<void>()
  const updates: unknown[] = []
  onTestFinished(() => {
    hold.resolve()
    vi.unstubAllEnvs()
    localStorage.removeItem(key)
  })
  server.use(
    http.get(`${endpoint}sessions`, () => HttpResponse.json([active, deleted])),
    http.get(`${endpoint}thresholds`, () => HttpResponse.json([])),
    http.patch(`${endpoint}sessions`, async ({ request }) => {
      const params = new URL(request.url).searchParams
      expect(params.get('user_id')).toBe(`eq.${owner}`)
      expect(params.get('id')).toBe(`eq.${active.id}`)
      expect(request.headers.get('authorization')).toBe('Bearer learner-token')
      updates.push(await request.json())
      if (updates.length === 1) await hold.promise
      return HttpResponse.json([{ id: active.id }])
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
  await waitFor(() => expect(result.current.sessions).toEqual([active]))
  expect(result.current.deleted).toEqual([deleted])
  act(() => result.current.setDeleted(active.id, true))
  await waitFor(() => expect(updates).toHaveLength(1))
  expect(result.current.sessions).toEqual([])
  act(() => result.current.setDeleted(active.id, false))
  expect(result.current.sessions).toEqual([{ ...active, deleted_at: null }])
  expect(localStorage.getItem(key)).toContain('"deleted_at":null')
  hold.resolve()
  await waitFor(() => expect(localStorage.getItem(key)).toBeNull())
  expect(updates).toEqual([
    { deleted_at: expect.any(String) },
    { deleted_at: null },
  ])
})

it('breaks down all 14 saved Al-Ahzab marks on the five pages of a partial read', async () => {
  const passage = buildPlan(
    { surah: 33, fromAyah: 36, toAyah: 73 },
    'qul-1405h',
  )
  // Synthetic distribution for a saved read from before hints counted by default.
  const hints = [4, 3, 2, 0, 5].flatMap((count, index) =>
    passage.words
      .filter((word) => passage.pageOf(word) === 423 + index)
      .slice(0, count),
  )
  const session = finishRead(
    passage,
    'qul-1405h',
    passage.words.length - 1,
    hints,
    {},
    startClock(0),
    796000,
  )
  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(
    key,
    JSON.stringify({
      sessions: [
        {
          ...session,
          reads: session.reads.map((r) => ({ ...r, scoring: undefined })),
          mistakes: [],
        },
      ],
      rules: [],
    }),
  )
  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)
  await user.click(screen.getByRole('button', { name: 'History & flags' }))
  await user.click(screen.getByRole('button', { name: /الأحزاب/ }))
  expect(
    screen.getByRole('button', { name: 'Review marked words (14)' }),
  ).toBeVisible()
  expect(screen.getByRole('row', { name: 'Mistakes 14' })).toBeVisible()
  for (const name of [
    '423 4 Flagged',
    '424 3 —',
    '425 2 —',
    '426 0 —',
    '427 5 Flagged',
  ]) {
    expect(screen.getByRole('row', { name })).toBeVisible()
  }
})

it('preserves explicit exclusions after reopening even when no mistakes remain', () => {
  const session = read(1)
  expect(session.mistakes).toEqual(['112:1:1', '113:1:1'])
  const legacy = recitation.parse({
    ...session,
    reads: session.reads.map((r) => ({ ...r, scoring: undefined })),
    hints: [...session.hints, '112:1:1'],
    mistakes: ['113:1:1'],
  })
  expect(legacy.hints).toEqual(session.hints)
  expect(legacy.mistakes).toEqual(session.hints)
  const reopened = recitation.parse({ ...legacy, mistakes: [] })
  expect(reopened.mistakes).toEqual([])
  expect(reopened.hints).toEqual(session.hints)
})

it('shows both parts of the final printed word in the opening of As-Saffat 130', async () => {
  const passage = buildPlan(
    { surah: 37, fromAyah: 130, toAyah: 130 },
    'qul-1405h',
  )

  const session = finishRead(
    passage,
    'qul-1405h',
    0,
    [],
    {},
    startClock(0),
    9000,
  )

  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(key, JSON.stringify({ sessions: [session], rules: [] }))
  onTestFinished(() => localStorage.removeItem(key))

  const user = userEvent.setup()
  render(<Companion />)

  await user.click(screen.getByRole('button', { name: 'History & flags' }))
  await user.click(screen.getByRole('button', { name: /9s Partial read/ }))

  expect(
    screen.getByRole('button', { name: 'Resume from سَلَـٰمٌ عَلَىٰٓ إِلْ يَاسِينَ' }),
  ).toBeVisible()
})

it('keeps a partial read reviewable without Resume when its saved end precedes the start', async () => {
  const session = finishRead(plan, 'qul-1405h', 2, [], {}, startClock(0), 9000)
  const reads = session.reads.map((read) => ({
    ...read,
    continuation: {
      ...read.continuation,
      selection: { page: 604, last: 603 },
    },
  }))

  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(
    key,
    JSON.stringify({ sessions: [{ ...session, reads }], rules: [] }),
  )
  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)

  await user.click(screen.getByRole('button', { name: 'History & flags' }))
  await user.click(screen.getByRole('button', { name: /9s Partial read/ }))

  expect(screen.getByRole('heading', { name: 'Al-Ikhlas · 1' })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: /Resume/ }),
  ).not.toBeInTheDocument()
})

it('compares the latest covering passage and counts only its shared words on the same page', async () => {
  const passage = buildPlan({ surah: 112, fromAyah: 2, toAyah: 4 }, 'qul-1405h')
  const current = finishRead(
    passage,
    'qul-1405h',
    2,
    [],
    {},
    startClock(90000),
    99000,
  )
  const shorter = finishRead(
    passage,
    'qul-1405h',
    1,
    [],
    {},
    startClock(80000),
    82000,
  )
  const longer = finishRead(
    plan,
    'qul-1405h',
    9,
    ['112:1:1', '112:2:1', '112:3:1', '112:3:2'],
    {},
    startClock(60000),
    72000,
  )
  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(
    key,
    JSON.stringify({
      sessions: [read(0), longer, shorter, current],
      rules: [],
    }),
  )
  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)
  await user.click(screen.getByRole('button', { name: 'History & flags' }))
  await user.click(screen.getByRole('button', { name: /9s Partial read/ }))
  expect(
    screen.getByRole('row', { name: 'Mistakes 0 2 2 fewer' }),
  ).toBeVisible()
  expect(screen.getByRole('row', { name: '604 0 2 —' })).toBeVisible()
  expect(
    screen.getByRole('row', { name: 'Active time 9s 2–3 · partial 12s 1–3 —' }),
  ).toBeVisible()
})

it('compares active time for matching partial reads and skips a newer read starting too late', async () => {
  const passage = buildPlan({ surah: 112, fromAyah: 2, toAyah: 3 }, 'qul-1405h')
  const laterStart = buildPlan(
    { surah: 112, fromAyah: 3, toAyah: 4 },
    'qul-1405h',
  )
  const sessions = [
    finishRead(passage, 'qul-1405h', 5, ['112:2:1'], {}, startClock(0), 11000),
    finishRead(laterStart, 'qul-1405h', 6, [], {}, startClock(20000), 28000),
    finishRead(passage, 'qul-1405h', 5, [], {}, startClock(30000), 39000),
  ]
  const key = 'hifdh-companion:history:guest'
  localStorage.setItem(key, JSON.stringify({ sessions, rules: [] }))
  onTestFinished(() => localStorage.removeItem(key))
  const user = userEvent.setup()
  render(<Companion />)
  await user.click(screen.getByRole('button', { name: 'History & flags' }))
  await user.click(screen.getByRole('button', { name: /9s Partial read/ }))
  expect(
    screen.getByRole('row', { name: 'Mistakes 0 1 1 fewer' }),
  ).toBeVisible()
  expect(
    screen.getByRole('row', { name: 'Active time 9s 11s 2s less' }),
  ).toBeVisible()
})
