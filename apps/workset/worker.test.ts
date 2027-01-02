import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest'
import { createWorker } from './worker.ts'
import { createStagingSync } from './v3/rehearsal/site.ts'
import type { ArchiveRecords, Workout } from './model.ts'

const origin = 'https://log.example'
const user = { 'oai-authenticated-user-id': 'synthetic-user' }
const env = {
  WORKSET_SUPABASE_URL: 'https://db.example',
  WORKSET_SUPABASE_KEY: 'test-publishable',
  WORKSET_SYNC_SECRET: 'test-private',
}
const html =
  '<head></head><body id="app"><script id="workset-seed">"🏋️ \\u003c"</script></body>'
const endpoint = '/api/workset'
const read = 'https://db.example/rest/v1/rpc/prototype_workset__read'
const save = 'https://db.example/rest/v1/rpc/prototype_workset__save'
const site = createWorker(html)
const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function visit(path: string, headers: HeadersInit = user) {
  return new Request(origin + path, { headers })
}

function put(payload: unknown, headers: Record<string, string> = {}) {
  return new Request(origin + endpoint, {
    method: 'PUT',
    headers: {
      ...user,
      Origin: origin,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(payload),
  })
}

const workout: Workout = {
  id: '1',
  title: 'Push',
  date: '2026-01-01',
  note: '',
  source: 'local',
  durationSeconds: null,
  link: '',
  exercises: [
    {
      id: '1A',
      name: 'Bench Press (6-8)',
      variantId: 'Bench Press (6-8)',
      movement: 'Bench Press',
      repTarget: '6-8',
      sets: [
        {
          number: 1,
          reps: 7,
          weight: 60,
          unit: 'kg',
          drops: [{ reps: 4, weight: 45, unit: 'kg' }],
        },
      ],
    },
  ],
}
const data: ArchiveRecords = {
  workouts: [workout],
  gyms: [],
  machines: [],
  familyOverrides: { ['__proto__']: 'Bench Press' },
  importedSetups: {},
  variantProfiles: {},
  lastGymId: '',
  planState: { templates: [], blocks: [] },
}
const change = { revision: 1, data }

test('the private page includes the sync flag only when configured', async () => {
  const disabled = await site.fetch(visit('/'), {
    ...env,
    WORKSET_SYNC_SECRET: '',
  })
  expect(await disabled.text()).toBe(html)
  const enabled = await site.fetch(visit('/index.html'), env)
  expect(enabled.headers.get('cache-control')).toContain('no-store')
  expect(await enabled.text()).toBe(
    html.replace(
      '</head>',
      '<meta name="workset-sync" content="enabled"></head>',
    ),
  )
  expect((await site.fetch(visit(endpoint), {})).status).toBe(503)
  expect((await site.fetch(visit('/unknown'), env)).status).toBe(404)
})

test('a missing Site user, cross-origin write or damaged archive never reaches Supabase', async () => {
  const bad: Array<[Request, number]> = [
    [visit('/', {}), 401],
    [visit(endpoint, {}), 401],
    [put(change, { 'oai-authenticated-user-id': '' }), 401],
    [put(change, { Origin: 'https://other.example' }), 403],
    [put(change, { Origin: '' }), 403],
    [put(change, { 'Content-Type': 'text/plain' }), 415],
    [put({ revision: 0, data: { workouts: [] } }), 400],
    [put({ revision: -1, data }), 400],
    [
      put({
        revision: 0,
        data: { ...data, workouts: [{ source: 'imported' }] },
      }),
      400,
    ],
    [put({ revision: 0, data: { ...data, sync: {} } }), 400],
    [new Request(origin + endpoint, { method: 'DELETE', headers: user }), 405],
  ]
  for (const [request, status] of bad) {
    const response = await site.fetch(request, env)
    expect(response.status).toBe(status)
  }
})

test('saves carry the revision, movement, target and drops with server-only credentials', async () => {
  const received: Array<{ headers: Headers; body: unknown }> = []
  server.use(
    http.post(save, async ({ request }) => {
      received.push({ headers: request.headers, body: await request.json() })
      return HttpResponse.json({ revision: 2 })
    }),
    http.post(read, async ({ request }) => {
      received.push({ headers: request.headers, body: await request.json() })
      return HttpResponse.json({ revision: 2, data })
    }),
  )
  const supplied = {
    'X-Workset-Key': 'wrong',
    Authorization: 'unused',
    Cookie: 'test-session',
  }
  const saved = await site.fetch(put(change, supplied), env)
  expect(await saved.json()).toEqual({ revision: 2 })
  const result = await site.fetch(
    visit(endpoint, { ...user, ...supplied }),
    env,
  )
  expect(await result.json()).toEqual({ revision: 2, data })
  expect(received).toHaveLength(2)
  expect(received[0]?.body).toMatchObject({
    expected_revision: 1,
    payload: data,
  })
  expect(received[0]?.body).not.toHaveProperty('payload.csv')
  expect(received[1]?.body).toEqual({})
  for (const { headers } of received) {
    expect(headers.get('apikey')).toBe(env.WORKSET_SUPABASE_KEY)
    expect(headers.get('X-Workset-Key')).toBe(env.WORKSET_SYNC_SECRET)
    expect(headers.has('Cookie')).toBe(false)
    expect(headers.has('Authorization')).toBe(false)
    expect(headers.has('oai-authenticated-user-id')).toBe(false)
  }
})

test('stale writes reach the client as conflicts without database details', async () => {
  server.use(
    http.post(save, () => new HttpResponse('private detail', { status: 409 })),
  )
  const result = await site.fetch(put(change), env)
  expect(result.status).toBe(409)
  expect(await result.text()).toBe('')
})

test('database errors and hidden rows return no sensitive details', async () => {
  for (const response of [
    new HttpResponse(env.WORKSET_SYNC_SECRET, { status: 403 }),
    HttpResponse.json(null),
    HttpResponse.error(),
  ]) {
    server.use(http.post(read, () => response))
    const result = await site.fetch(visit(endpoint), env)
    expect(result.status).toBe(502)
    expect(await result.text()).toBe('')
  }
})

test('the isolated sync Worker denies missing or unrelated Site identities and cross-origin writes', async () => {
  const { rehearse } = await import('./v3/rehearsal/site.ts')
  const owner = user['oai-authenticated-user-id']
  const requests = [
    put({}, { 'oai-authenticated-user-id': '' }),
    put({}, { 'oai-authenticated-user-id': 'someone-else' }),
    put({}, { Origin: 'https://other.example' }),
  ]

  const responses = await Promise.all(
    requests.map((request) =>
      rehearse(request, owner, async () => new Response()),
    ),
  )

  expect(responses.map(({ status }) => status)).toEqual([403, 403, 403])
})

const staging = {
  apikey: 'synthetic-public',
  validator: 'server-only',
  scenario: 'default',
}

function syncRequest(headers: Record<string, string>) {
  return new Request(origin + '/api/rehearsal', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ since: 0 }),
  })
}

const syncRpc = 'http://127.0.0.1:54321/rest/v1/rpc/workset_rehearse'

test('the staging owner reads through Auth without passing client-supplied Site or validator credentials', async () => {
  const handle = createStagingSync(staging)
  const page = { head: 0, receipt: null, events: [] }
  const Authorization = 'Bearer synthetic-owner'

  server.use(
    http.post(syncRpc, ({ request }) => {
      expect(request.headers.get('Authorization')).toBe(Authorization)
      expect(request.headers.get('X-Workset-Key')).toBeNull()
      expect(request.headers.get('X-Workset-Validator')).toBe(staging.validator)
      expect(request.headers.get('X-Workset-Rehearsal')).toBe(staging.scenario)
      return HttpResponse.json(page, {
        headers: { 'X-Workset-Validator': staging.validator },
      })
    }),
  )

  const response = await handle(
    syncRequest({
      Authorization,
      'X-Workset-Key': 'untrusted',
      'X-Workset-Rehearsal': 'other',
      'X-Workset-Validator': 'untrusted',
    }),
  )

  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toContain('no-store')
  expect(response.headers.get('X-Workset-Validator')).toBeNull()
  expect(await response.json()).toEqual(page)
})

test('QA sends the owner token to the staging journal without a rehearsal selector', async () => {
  const handle = createStagingSync({ ...staging, target: 'qa' })
  const Authorization = 'Bearer synthetic-owner'
  const page = { head: 0, receipt: null, events: [] }

  server.use(
    http.post(
      'https://bponobzvbmaxxawybiac.supabase.co/rest/v1/rpc/prototype_workset__stage',
      ({ request }) => {
        expect(request.headers.get('Authorization')).toBe(Authorization)
        expect(request.headers.get('X-Workset-Validator')).toBe(
          staging.validator,
        )
        expect(request.headers.has('X-Workset-Rehearsal')).toBe(false)
        return HttpResponse.json(page)
      },
    ),
  )

  const response = await handle(syncRequest({ Authorization }))

  expect(await response.json()).toEqual(page)
})

test('a missing owner token or cross-origin request never reaches the staging database', async () => {
  const handle = createStagingSync(staging)
  let calls = 0
  server.use(
    http.post(syncRpc, () => {
      calls++
      return HttpResponse.json({})
    }),
  )

  const missing = await handle(syncRequest(user))
  const crossOrigin = await handle(
    syncRequest({
      Origin: 'https://other.example',
      Authorization: 'Bearer test',
    }),
  )

  expect(missing.status).toBe(401)
  expect(crossOrigin.status).toBe(403)
  expect(calls).toBe(0)
})

test('only the configured Site owner can read with the server key even when a bearer token is supplied', async () => {
  const site = { owner: user['oai-authenticated-user-id'], key: 'private-key' }
  const handle = createStagingSync({ ...staging, site })
  const Authorization = 'Bearer unwanted'

  server.use(
    http.post(syncRpc, ({ request }) => {
      expect(request.headers.get('Authorization')).toBeNull()
      expect(request.headers.get('X-Workset-Key')).toBe(site.key)
      return HttpResponse.json({ head: 0, events: [], receipt: null })
    }),
  )

  const denied = await handle(syncRequest({ Authorization }))
  const allowed = await handle(syncRequest({ ...user, Authorization }))

  expect(denied.status).toBe(403)
  expect(allowed.status).toBe(200)
})

test('staging keeps database error details private and reports a network failure as unavailable', async () => {
  const handle = createStagingSync(staging)
  const auth = { Authorization: 'Bearer synthetic-owner' }

  server.use(
    http.post(syncRpc, () =>
      HttpResponse.text('sensitive detail', { status: 403 }),
    ),
  )
  const denied = await handle(syncRequest(auth))
  server.use(http.post(syncRpc, () => HttpResponse.error()))
  const outage = await handle(syncRequest(auth))

  expect(denied.status).toBe(403)
  expect(await denied.text()).toBe('')
  expect(outage.status).toBe(503)
})

test('staging rejects unsupported routes, methods and non-JSON bodies before sync', async () => {
  const handle = createStagingSync(staging)
  const headers = { Origin: origin, Authorization: 'Bearer synthetic-owner' }
  const url = origin + '/api/rehearsal'

  const wrongPath = await handle(visit('/api/workset', headers))
  const get = await handle(visit('/api/rehearsal', headers))
  const plain = await handle(
    new Request(url, { method: 'POST', headers, body: '{}' }),
  )

  expect([wrongPath.status, get.status, plain.status]).toEqual([404, 405, 415])
})
