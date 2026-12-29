import assert from 'node:assert/strict'
import test from 'node:test'
import { createState } from './storage.js'
import { createSync, markChanged, sameRecords } from './sync.js'

function workout(id, title = id) {
  return {
    id,
    title,
    date: '2026-01-01',
    note: '',
    source: 'local',
    exercises: [],
  }
}

function archive(...ids) {
  return { ...createState(), workouts: ids.map((id) => workout(id)) }
}

function server(initial = null) {
  let revision = initial ? 1 : 0
  let data = initial
  const uploads = []
  return {
    uploads,
    get data() {
      return data
    },
    write(next) {
      data = next
      revision++
    },
    async request(url, init) {
      assert.equal(url, '/api/workset')
      assert.equal(init.credentials, 'same-origin')
      if (init.method === 'GET') return Response.json({ revision, data })
      assert.equal(init.method, 'PUT')
      assert.equal(init.headers['Content-Type'], 'application/json')
      const payload = JSON.parse(init.body)
      assert.equal(Object.hasOwn(payload.data, 'sync'), false)
      if (payload.revision !== revision)
        return new Response(null, { status: 409 })
      uploads.push(payload)
      data = payload.data
      revision++
      return Response.json({ revision })
    },
  }
}

function browser(cloud, initial = createState()) {
  let state = initial
  const statuses = []
  const driver = {
    read: async () => structuredClone(state),
    commit: async (update) => {
      state = update(structuredClone(state))
      return structuredClone(state)
    },
    request: cloud.request,
    update: (change) => {
      state = markChanged(state, change(state))
    },
    get state() {
      return state
    },
    get status() {
      return statuses.at(-1)
    },
    connect: (canDownload) =>
      createSync({
        canDownload,
        read: driver.read,
        commit: (update) => driver.commit(update),
        request: (...args) => driver.request(...args),
        status: (value) => statuses.push(value),
      }),
  }
  return driver
}

test('first use gathers existing workouts on both devices without copying the embedded seed', async () => {
  const cloud = server()
  const first = browser(cloud, archive('phone'))
  const second = browser(cloud, archive('tablet'))
  await first.connect().sync()
  await second.connect().sync()
  await first.connect().sync()
  assert.equal(first.status, 'synced')
  assert.deepEqual(first.state, second.state)
  assert.deepEqual(cloud.data.workouts.map((w) => w.id).sort(), [
    'phone',
    'tablet',
  ])
  assert.equal(Object.hasOwn(cloud.data, 'csv'), false)
  assert.equal(Object.hasOwn(cloud.data, 'sync'), false)
  assert.deepEqual(first.state.sync, { revision: 2, dirty: false })
  const third = browser(cloud)
  await third.connect().sync()
  assert.deepEqual(third.state, first.state)
  assert.equal(cloud.uploads.length, 2)
})

test('explicit null CSV remains distinct from the default embedded archive', async () => {
  const cloud = server()
  const browser1 = browser(cloud)
  browser1.update((state) => ({ ...state, csv: null }))
  await browser1.connect().changed()
  assert.equal(cloud.data.csv, null)
  const browser2 = browser(cloud)
  await browser2.connect().sync()
  assert.equal(browser2.state.csv, null)
  browser1.update((state) => {
    const { csv, ...rest } = state
    return rest
  })
  await browser1.connect().changed()
  await browser2.connect().sync()
  assert.equal(Object.hasOwn(browser2.state, 'csv'), false)
})

test('malformed cloud data, an invalid replacement CSV or unparseable replies never replace local edits', async () => {
  for (const bad of [
    null,
    { ...createState(), workouts: [{}] },
    { ...createState(), csv: { name: 'bad.csv', text: 'bad data' } },
  ]) {
    const cloud = server(archive('old'))
    const phone = browser(cloud)
    const sync = phone.connect()
    await sync.sync()
    const previous = phone.state
    cloud.write(bad)
    await sync.sync()
    assert.equal(phone.status, 'error')
    assert.deepEqual(phone.state, previous)
    assert.equal(cloud.uploads.length, 0)
    phone.request = async () => new Response('Please sign in')
    await sync.sync()
    assert.equal(phone.status, 'error')
    assert.deepEqual(phone.state, previous)
  }
})

test('a dropped acknowledgement recovers after reload and does not duplicate a workout', async () => {
  const cloud = server()
  const phone = browser(cloud)
  phone.request = async (url, init) => {
    const response = await cloud.request(url, init)
    if (init.method === 'PUT')
      throw new TypeError('connection dropped after server commit')
    return response
  }
  phone.update((state) => ({ ...state, workouts: [workout('w')] }))
  await phone.connect().changed()
  assert.equal(phone.status, 'offline')
  assert.equal(phone.state.sync.dirty, true)
  const resumed = browser(cloud, phone.state)
  await resumed.connect().sync()
  assert.equal(resumed.status, 'synced')
  assert.equal(resumed.state.sync.dirty, false)
  assert.equal(cloud.uploads.length, 1)
  assert.equal(cloud.data.workouts.length, 1)
})

test('in-flight local changes to the same workout are rebased on the accepted PUT', async () => {
  const cloud = server()
  const phone = browser(cloud)
  const sync = phone.connect()
  phone.request = async (url, init) => {
    const response = await cloud.request(url, init)
    if (init.method === 'PUT' && cloud.uploads.length === 1) {
      phone.update((state) => ({
        ...state,
        workouts: [workout('w', 'Corrected')],
      }))
      sync.changed()
    }
    return response
  }
  phone.update(() => archive('w'))
  await sync.changed()
  assert.equal(phone.status, 'synced')
  assert.equal(cloud.data.workouts[0].title, 'Corrected')
  assert.deepEqual(phone.state.sync, { revision: 2, dirty: false })
})

test('edits saved while applying a cloud download are protected by the storage transaction', async () => {
  const cloud = server(archive('desktop'))
  const phone = browser(cloud)
  const commit = phone.commit
  phone.commit = (update) => {
    phone.commit = commit
    phone.update(() => archive('phone'))
    return commit(update)
  }
  await phone.connect().sync()
  assert.equal(phone.status, 'synced')
  assert.deepEqual(cloud.data.workouts.map((w) => w.id).sort(), [
    'desktop',
    'phone',
  ])
})

test('conflicting changes to one workout require a fresh choice if the cloud version changed', async () => {
  const cloud = server(archive('one'))
  const phone = browser(cloud)
  const sync = phone.connect()
  await sync.sync()
  phone.update((state) => ({ ...state, workouts: [workout('one', 'local')] }))
  cloud.write({ ...cloud.data, workouts: [workout('one', 'server')] })
  await sync.changed()
  assert.equal(phone.status, 'conflict')
  assert.equal(phone.state.workouts[0].title, 'local')
  cloud.write({ ...cloud.data, workouts: [workout('one', 'newer')] })
  await sync.resolve('local')
  assert.equal(phone.status, 'conflict')
  assert.equal(cloud.uploads.length, 0)
  await sync.resolve('remote')
  assert.equal(phone.status, 'synced')
  assert.equal(phone.state.workouts[0].title, 'newer')
  assert.equal(cloud.uploads.length, 0)
  phone.update((state) => ({ ...state, workouts: [workout('one', 'chosen')] }))
  cloud.write({ ...cloud.data, workouts: [workout('one', 'server')] })
  await sync.changed()
  await sync.resolve('local')
  assert.equal(cloud.data.workouts[0].title, 'chosen')
  assert.equal(cloud.uploads.length, 1)
})

test('disjoint profile keys survive offline edits and conflict retries', async () => {
  const cloud = server(createState())
  const phone = browser(cloud)
  await phone.connect().sync()
  phone.update((state) => ({
    ...state,
    familyOverrides: { ['__proto__']: 'Upper' },
  }))
  phone.request = async () => {
    throw new TypeError('offline')
  }
  await phone.connect().changed()
  assert.equal(phone.status, 'offline')
  assert.equal(phone.state.sync.dirty, true)
  cloud.write({ ...cloud.data, familyOverrides: { row: 'Back' } })
  phone.request = cloud.request
  await phone.connect().sync()
  assert.equal(phone.status, 'synced')
  assert.deepEqual(cloud.data.familyOverrides, {
    ['__proto__']: 'Upper',
    row: 'Back',
  })
})

test('a write racing the initial PUT is fetched again and merged once', async () => {
  const cloud = server()
  const phone = browser(cloud, archive('phone'))
  let raced = false
  phone.request = async (url, init) => {
    if (init.method === 'PUT' && !raced) {
      cloud.write(archive('tablet'))
      raced = true
    }
    return cloud.request(url, init)
  }
  await phone.connect().sync()
  assert.equal(phone.status, 'synced')
  assert.deepEqual(cloud.data.workouts.map((w) => w.id).sort(), [
    'phone',
    'tablet',
  ])
  assert.equal(cloud.uploads.length, 1)
  assert.equal(cloud.uploads[0].revision, 1)
})

test('downloads wait for an open editor and merge its saved changes afterward', async () => {
  const cloud = server(createState())
  const phone = browser(cloud)
  let editing = false
  const sync = phone.connect(() => !editing)
  await sync.sync()
  const original = phone.state
  assert.equal(sameRecords(original, createState()), true)
  editing = true
  cloud.write({ ...cloud.data, gyms: [{ id: 'gym1', name: 'North' }] })
  await sync.sync()
  assert.equal(phone.status, 'deferred')
  assert.deepEqual(phone.state, original)
  phone.update((state) => ({ ...state, gyms: [{ id: 'gym2', name: 'South' }] }))
  await sync.changed()
  assert.equal(phone.status, 'deferred')
  assert.equal(cloud.uploads.length, 0)
  editing = false
  await sync.sync()
  assert.equal(phone.status, 'synced')
  assert.equal(sameRecords(phone.state, original), false)
  assert.deepEqual(cloud.data.gyms.map((gym) => gym.id).sort(), [
    'gym1',
    'gym2',
  ])
  assert.equal(sameRecords(cloud.data, phone.state), true)
})
