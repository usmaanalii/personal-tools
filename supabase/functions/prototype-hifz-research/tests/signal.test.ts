import { createHash } from 'node:crypto'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../../tests/server'
import { createWorker } from '../worker'

const url = 'https://local.example.test'
const origin = 'https://planner.example.test'
const owner = '31400000-0000-4000-8000-000000000001'
const job = '31400000-0000-4000-8000-000000000002'
const queue = `${url}/rest/v1/prototype_hifz__research`
const delivery = {
  origin,
  from: 'sender@example.test',
  to: 'owner@example.test',
  sender: 'send-only',
  anon: 'public',
}

function signal(method = 'POST', site = origin) {
  const handle = createWorker({
    url,
    owner,
    key: 'service',
    digest: createHash('sha256').update('worker').digest('hex'),
    delivery,
  })

  return handle(
    new Request(`${url}/functions/v1/prototype-hifz-research/v1/signal`, {
      method,
      headers: { origin: site, authorization: 'Bearer learner' },
    }),
  )
}

it('sends the same opaque key and fixed email on replay for the newest pending job', async () => {
  const messages: unknown[] = []
  server.use(
    http.get(`${url}/auth/v1/user`, () => HttpResponse.json({ id: owner })),
    http.get(queue, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        request.headers.get('authorization') !== 'Bearer learner' ||
        request.headers.get('apikey') !== 'public' ||
        params.get('user_id') !== `eq.${owner}` ||
        params.get('suggestion') !== 'is.null' ||
        !params.get('deadline')?.startsWith('gt.') ||
        !params.get('select')?.includes('prototype_hifz__workers!inner') ||
        params.get('order') !== 'deadline.desc,job.desc' ||
        params.get('limit') !== '1'
      )
        return HttpResponse.error()

      return HttpResponse.json([{ job }])
    }),
    http.post('https://api.resend.com/emails', async ({ request }) => {
      messages.push({
        auth: request.headers.get('authorization'),
        key: request.headers.get('idempotency-key'),
        body: await request.json(),
      })

      return HttpResponse.json({ id: crypto.randomUUID() })
    }),
  )

  const first = await signal()
  const retry = await signal()

  expect(first.status).toBe(204)
  expect(retry.status).toBe(204)
  expect(first.headers.get('access-control-allow-origin')).toBe(origin)
  expect(messages).toEqual(
    Array(2).fill({
      auth: 'Bearer send-only',
      key: createHash('sha256').update(job).digest('hex'),
      body: {
        from: delivery.from,
        to: delivery.to,
        subject: 'Hifz research ready',
        text: 'Check the private queue.',
      },
    }),
  )
})

it('allows the planner preflight without looking up a user', async () => {
  const response = await signal('OPTIONS')

  expect(response.status).toBe(204)
  expect(response.headers.get('access-control-allow-origin')).toBe(origin)
  expect(response.headers.get('access-control-allow-headers')).toContain(
    'authorization',
  )
  expect(response.headers.get('access-control-allow-methods')).toBe('POST')
})

it('refuses a different site even for preflight', async () => {
  const response = await signal('OPTIONS', 'https://other.example.test')

  expect(response.status).toBe(403)
  expect(response.headers.has('access-control-allow-origin')).toBe(false)
})

it('rejects reads without contacting Supabase', async () => {
  expect((await signal('GET')).status).toBe(405)
})

it('skips delivery when no live unanswered jobs remain', async () => {
  server.use(
    http.get(`${url}/auth/v1/user`, () => HttpResponse.json({ id: owner })),
    http.get(queue, () => HttpResponse.json([])),
  )

  const response = await signal()

  expect(response.status).toBe(204)
})

it('reports a rejected email without exposing the provider response or retrying', async () => {
  let sends = 0
  server.use(
    http.get(`${url}/auth/v1/user`, () => HttpResponse.json({ id: owner })),
    http.get(queue, () => HttpResponse.json([{ job }])),
    http.post('https://api.resend.com/emails', () => {
      sends += 1
      return new HttpResponse('private details', { status: 429 })
    }),
  )

  const response = await signal()

  expect(response.status).toBe(503)
  expect(await response.text()).toBe('')
  expect(sends).toBe(1)
})

it.each([HttpResponse.error, () => HttpResponse.json([], { status: 503 })])(
  'reports queue outages without sending',
  async (failure) => {
    server.use(
      http.get(`${url}/auth/v1/user`, () => HttpResponse.json({ id: owner })),
      http.get(queue, () => failure()),
    )

    const response = await signal()

    expect(response.status).toBe(503)
    expect(response.headers.get('access-control-allow-origin')).toBe(origin)
  },
)

it('leaves the signal route unavailable when mail settings are incomplete', async () => {
  const handle = createWorker({
    url,
    owner,
    key: 'service',
    digest: createHash('sha256').update('worker').digest('hex'),
    delivery: { ...delivery, sender: '' },
  })

  const response = await handle(
    new Request(`${url}/functions/v1/prototype-hifz-research/v1/signal`, {
      method: 'OPTIONS',
      headers: { origin },
    }),
  )

  expect(response.status).toBe(401)
})

it('rejects the private worker bearer as a browser login before forwarding it', async () => {
  const handle = createWorker({
    url,
    owner,
    key: 'service',
    digest: createHash('sha256').update('learner').digest('hex'),
    delivery,
  })

  const response = await handle(
    new Request(`${url}/functions/v1/prototype-hifz-research/v1/signal`, {
      method: 'POST',
      headers: { origin, authorization: 'Bearer learner' },
    }),
  )

  expect(response.status).toBe(401)
})

it('rejects an unauthenticated POST before contacting Auth', async () => {
  const handle = createWorker({
    url,
    owner,
    key: 'service',
    digest: createHash('sha256').update('worker').digest('hex'),
    delivery,
  })

  const response = await handle(
    new Request(`${url}/functions/v1/prototype-hifz-research/v1/signal`, {
      method: 'POST',
      headers: { origin },
    }),
  )

  expect(response.status).toBe(401)
})
