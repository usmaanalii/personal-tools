import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest'
import { z } from 'zod'
import { validateRecords } from './backup.ts'
import type { ArchiveRecords, ArchiveState, Workout } from './model.ts'
import { createState } from './storage.ts'
import {
  createSync,
  markChanged,
  sameRecords,
  type SyncStatus,
} from './sync.ts'

const origin = new URL('https://workset.example')
const endpoint = new URL('/api/workset', origin).href
const server = setupServer()
beforeAll(() => {
  vi.stubGlobal('location', origin)
  server.listen({ onUnhandledFrame: 'error' })
})
afterEach(() => server.resetHandlers())
afterAll(() => {
  server.close()
  vi.unstubAllGlobals()
})

function workout(id: string, title = id): Workout {
  return {
    id,
    title,
    date: '2026-01-01',
    note: '',
    source: 'local',
    exercises: [],
    durationSeconds: null,
    link: '',
  }
}
function archive(...ids: string[]): ArchiveRecords {
  return { ...createState(), workouts: ids.map((id) => workout(id)) }
}

function cloudArchive(initial: ArchiveRecords | null = null) {
  let revision = initial ? 1 : 0
  let data = initial
  const uploads: number[] = []
  const cloud = {
    uploads,
    get data() {
      if (!data) throw new Error('Expected a cloud archive')
      return data
    },
    write(next: ArchiveRecords) {
      data = next
      revision++
    },
    beforeWrite: () => {},
    onSaved: (): Response | undefined => undefined,
  }
  server.use(
    http.get(endpoint, ({ request }) => {
      expect(request.credentials).toBe('same-origin')
      return Response.json({ revision, data })
    }),
    http.put(endpoint, async ({ request }) => {
      expect(request.credentials).toBe('same-origin')
      expect(request.headers.get('content-type')).toBe('application/json')
      const incoming = z
        .object({
          revision: z.int(),
          data: z.object({ sync: z.never().optional() }).passthrough(),
        })
        .parse(await request.json())
      cloud.beforeWrite()
      if (incoming.revision !== revision)
        return new Response(null, { status: 409 })
      uploads.push(revision)
      cloud.write(validateRecords(incoming.data))
      return cloud.onSaved() ?? Response.json({ revision })
    }),
  )
  return cloud
}

type Update = (previous: ArchiveState) => ArchiveState

function browser(initial: ArchiveState = createState()) {
  let state = initial
  const statuses: SyncStatus[] = []
  const driver = {
    async commit(update: Update) {
      state = update(structuredClone(state))
      return structuredClone(state)
    },
    update(change: Update) {
      state = markChanged(state, change(state))
    },
    get state() {
      return state
    },
    get status() {
      return statuses.at(-1)
    },
    connect: (canDownload = () => true) =>
      createSync({
        canDownload,
        read: async () => structuredClone(state),
        commit: (update) => driver.commit(update),
        status: (value) => statuses.push(value),
      }),
  }
  return driver
}

test('first use gathers existing workouts on both devices without copying the embedded seed', async () => {
  const cloud = cloudArchive()
  const first = browser(archive('phone'))
  const second = browser(archive('tablet'))
  await first.connect().sync()
  await second.connect().sync()
  await first.connect().sync()
  expect(first.status).toBe('synced')
  expect(first.state).toStrictEqual(second.state)
  expect(cloud.data.workouts.map((w) => w.id).sort()).toEqual([
    'phone',
    'tablet',
  ])
  expect(cloud.data).not.toHaveProperty('csv')
  expect(first.state.sync).toEqual({ revision: 2, dirty: false })
  const third = browser()
  await third.connect().sync()
  expect(third.state).toStrictEqual(first.state)
  expect(cloud.uploads).toEqual([0, 1])
})

test('explicit null CSV remains distinct from the default embedded archive', async () => {
  const cloud = cloudArchive()
  const first = browser()
  first.update((state) => ({ ...state, csv: null }))
  await first.connect().changed()
  expect(cloud.data.csv).toBeNull()
  const second = browser()
  await second.connect().sync()
  expect(second.state.csv).toBeNull()
  first.update(({ csv, ...rest }) => rest)
  await first.connect().changed()
  await second.connect().sync()
  expect(second.state).not.toHaveProperty('csv')
})

test('malformed cloud data, an invalid replacement CSV or unparseable replies never replace local edits', async () => {
  const cloud = cloudArchive(archive('old'))
  const phone = browser()
  const sync = phone.connect()
  await sync.sync()
  const previous = phone.state
  for (const bad of [
    null,
    { ...createState(), workouts: [{}] },
    { ...createState(), csv: { name: 'bad.csv', text: 'bad data' } },
  ]) {
    server.use(
      http.get(endpoint, () => Response.json({ revision: 2, data: bad }), {
        once: true,
      }),
    )
    await sync.sync()
    expect(phone.status).toBe('error')
    expect(phone.state).toStrictEqual(previous)
  }
  server.use(http.get(endpoint, () => new Response('Please sign in')))
  await sync.sync()
  expect(phone.status).toBe('error')
  expect(phone.state).toStrictEqual(previous)
  expect(cloud.uploads).toHaveLength(0)
})

test('a dropped acknowledgement recovers after reload and does not duplicate a workout', async () => {
  const cloud = cloudArchive()
  const phone = browser()
  cloud.onSaved = () => HttpResponse.error()
  phone.update(() => archive('w'))
  await phone.connect().changed()
  expect(phone.status).toBe('offline')
  expect(phone.state.sync?.dirty).toBe(true)
  const resumed = browser(phone.state)
  await resumed.connect().sync()
  expect(resumed.status).toBe('synced')
  expect(resumed.state.sync?.dirty).toBe(false)
  expect(cloud.uploads).toHaveLength(1)
  expect(cloud.data.workouts).toHaveLength(1)
})

test('in-flight local changes to the same workout are rebased on the accepted PUT', async () => {
  const cloud = cloudArchive()
  const phone = browser()
  const sync = phone.connect()
  cloud.onSaved = () => {
    if (cloud.uploads.length === 1) {
      phone.update((state) => ({
        ...state,
        workouts: [workout('w', 'Corrected')],
      }))
      void sync.changed()
    }
    return undefined
  }
  phone.update(() => archive('w'))
  await sync.changed()
  expect(phone.status).toBe('synced')
  expect(cloud.data.workouts[0]?.title).toBe('Corrected')
  expect(phone.state.sync).toEqual({ revision: 2, dirty: false })
})

test('edits saved while applying a cloud download are protected by the storage transaction', async () => {
  const cloud = cloudArchive(archive('desktop'))
  const phone = browser()
  const commit = phone.commit
  phone.commit = (update) => {
    phone.commit = commit
    phone.update(() => archive('phone'))
    return commit(update)
  }
  await phone.connect().sync()
  expect(phone.status).toBe('synced')
  expect(cloud.data.workouts.map((w) => w.id).sort()).toEqual([
    'desktop',
    'phone',
  ])
})

test('conflicting changes to one workout require a fresh choice if the cloud version changed', async () => {
  const cloud = cloudArchive(archive('one'))
  const phone = browser()
  const sync = phone.connect()
  await sync.sync()
  phone.update((state) => ({ ...state, workouts: [workout('one', 'local')] }))
  cloud.write({ ...cloud.data, workouts: [workout('one', 'server')] })
  await sync.changed()
  expect(phone.status).toBe('conflict')
  expect(phone.state.workouts[0]?.title).toBe('local')
  cloud.write({ ...cloud.data, workouts: [workout('one', 'newer')] })
  await sync.resolve('local')
  expect(phone.status).toBe('conflict')
  expect(cloud.uploads).toHaveLength(0)
  await sync.resolve('remote')
  expect(phone.status).toBe('synced')
  expect(phone.state.workouts[0]?.title).toBe('newer')
  expect(cloud.uploads).toHaveLength(0)
  phone.update((state) => ({ ...state, workouts: [workout('one', 'chosen')] }))
  cloud.write({ ...cloud.data, workouts: [workout('one', 'server')] })
  await sync.changed()
  await sync.resolve('local')
  expect(cloud.data.workouts[0]?.title).toBe('chosen')
  expect(cloud.uploads).toHaveLength(1)
})

test('disjoint profile keys survive offline edits and conflict retries', async () => {
  const cloud = cloudArchive(createState())
  const phone = browser()
  await phone.connect().sync()
  phone.update((state) => ({
    ...state,
    familyOverrides: { ['__proto__']: 'Upper' },
  }))
  server.use(http.get(endpoint, () => HttpResponse.error(), { once: true }))
  await phone.connect().changed()
  expect(phone.status).toBe('offline')
  expect(phone.state.sync?.dirty).toBe(true)
  cloud.write({ ...cloud.data, familyOverrides: { row: 'Back' } })
  await phone.connect().sync()
  expect(phone.status).toBe('synced')
  expect(cloud.data.familyOverrides).toEqual({
    ['__proto__']: 'Upper',
    row: 'Back',
  })
})

test('a write racing the initial PUT is fetched again and merged once', async () => {
  const cloud = cloudArchive()
  const phone = browser(archive('phone'))
  let raced = false
  cloud.beforeWrite = () => {
    if (!raced) {
      cloud.write(archive('tablet'))
      raced = true
    }
  }
  await phone.connect().sync()
  expect(phone.status).toBe('synced')
  expect(cloud.data.workouts.map((w) => w.id).sort()).toEqual([
    'phone',
    'tablet',
  ])
  expect(cloud.uploads).toEqual([1])
})

test('downloads wait for an open editor and merge its saved changes afterward', async () => {
  const cloud = cloudArchive(createState())
  const phone = browser()
  let editing = false
  const sync = phone.connect(() => !editing)
  await sync.sync()
  const original = phone.state
  expect(sameRecords(original, createState())).toBe(true)
  editing = true
  cloud.write({ ...cloud.data, gyms: [{ id: 'gym1', name: 'North' }] })
  await sync.sync()
  expect(phone.status).toBe('deferred')
  expect(phone.state).toStrictEqual(original)
  phone.update((state) => ({ ...state, gyms: [{ id: 'gym2', name: 'South' }] }))
  await sync.changed()
  expect(phone.status).toBe('deferred')
  expect(cloud.uploads).toHaveLength(0)
  editing = false
  await sync.sync()
  expect(phone.status).toBe('synced')
  expect(sameRecords(phone.state, original)).toBe(false)
  expect(cloud.data.gyms.map((gym) => gym.id).sort()).toEqual(['gym1', 'gym2'])
  expect(sameRecords(cloud.data, phone.state)).toBe(true)
})
