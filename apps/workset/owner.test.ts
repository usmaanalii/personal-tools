import { http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest'
import { createOwnerClient } from './owner.ts'
import { createState } from './storage.ts'

const api = 'https://workset.supabase.example'
const seedPath = api + '/rest/v1/prototype_workset__sync'
const server = setupServer(
  http.post(api + '/auth/v1/token', () =>
    Response.json({
      access_token: 'test-token',
      refresh_token: 'test-refresh',
      expires_in: 3600,
      token_type: 'bearer',
      user: { id: 'test-id', email: 'owner@example.test' },
    }),
  ),
)
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

test('a valid login without an owner row cannot open the archive', async () => {
  const client = createOwnerClient(api, 'public-key')
  expect(await client.open()).toBe('signed-out')
  server.use(http.get(seedPath, () => Response.json([])))
  await client.signInWithPassword('other@example.test', 'test-password')
  expect(await client.open()).toBe('denied')
})

test('owner bootstraps from the protected CSV and uses the shared revision protocol', async () => {
  const csv = 'Workout #,Date,Workout'
  const compressed = new Blob([csv])
    .stream()
    .pipeThrough(new CompressionStream('gzip'))
  const source = btoa(
    String.fromCharCode(
      ...new Uint8Array(await new Response(compressed).arrayBuffer()),
    ),
  )
  const state = createState()
  const saved: unknown[] = []
  server.use(
    http.get(seedPath, ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer test-token')
      expect(request.headers.get('apikey')).toBe('public-key')
      expect(new URL(request.url).searchParams.get('select')).toBe(
        'seed_gzip_base64',
      )
      return Response.json([{ seed_gzip_base64: source }])
    }),
    http.post(api + '/rest/v1/rpc/prototype_workset__read', ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer test-token')
      return Response.json({ revision: 2, data: state })
    }),
    http.post(
      api + '/rest/v1/rpc/prototype_workset__save',
      async ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer test-token')
        saved.push(await request.json())
        return Response.json({ revision: 3 })
      },
    ),
  )
  const client = createOwnerClient(api, 'public-key')
  await client.signInWithPassword('owner@example.test', 'test-password')
  const access = await client.open()
  if (typeof access === 'string') throw new Error('Expected access')
  expect(access.seed).toBe(csv)
  const { signal } = new AbortController()
  const read = await access.request(undefined, signal)
  expect(await read.json()).toEqual({ revision: 2, data: state })
  const write = await access.request({ revision: 2, data: state }, signal)
  expect(await write.json()).toEqual({ revision: 3 })
  expect(saved).toEqual([{ expected_revision: 2, payload: state }])
})

test('an expired session returns to sign-in without opening a cached archive', async () => {
  const client = createOwnerClient(api, 'public-key')
  server.use(http.get(seedPath, () => new Response(null, { status: 401 })))
  await client.signInWithPassword('owner@example.test', 'test-password')
  expect(await client.open()).toBe('signed-out')
})
