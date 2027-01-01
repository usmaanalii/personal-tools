import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createWorker } from '../worker'

const owner = '31400000-0000-4000-8000-000000000001'
const job = '31400000-0000-4000-8000-000000000002'
const url = 'https://local.example.test'
const queue = `${url}/rest/v1/prototype_hifz__research`

function request(method: string, params: object, token = 'test') {
  const handle = createWorker({
    url,
    owner,
    key: 'service',
    digest: createHash('sha256').update('test').digest('hex'),
  })

  return handle(
    new Request(`${url}/functions/v1/prototype-hifz-research/v1/mcp`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method,
        params,
      }),
    }),
  )
}

function call(name: string, args = {}, token = 'test') {
  return request('tools/call', { name, arguments: args }, token)
}

it('refuses a different bearer before reading the queue', async () => {
  const response = await call('pending_words', {}, 'other')

  expect(response.status).toBe(401)
  expect(await response.text()).toBe('')
})

it('blocks a valid bearer after the owner disconnects', async () => {
  server.use(
    http.get(url + '/rest/v1/prototype_hifz__workers', () =>
      HttpResponse.json([]),
    ),
  )

  const response = await call('pending_words')

  expect(response.status).toBe(403)
  expect(await response.text()).toBe('')
})

function connect() {
  server.use(
    http.get(`${url}/rest/v1/prototype_hifz__workers`, ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.get('user_id') === `eq.${owner}`
          ? [{ user_id: owner }]
          : [],
      ),
    ),
  )
}

it('advertises both tools without requiring Unicode property escapes in clients', async () => {
  connect()

  const response = await request('tools/list', {})
  const body = await response.text()

  expect(body).toContain('"name":"pending_words"')
  expect(body).toContain('"name":"submit_word"')
  expect(body).not.toContain('\\p{')
})

it('offers only the connected learner’s unfinished words and opaque jobs', async () => {
  connect()
  server.use(
    http.get(queue, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        params.get('user_id') !== `eq.${owner}` ||
        params.get('suggestion') !== 'is.null' ||
        !params.get('deadline')?.startsWith('gt.')
      )
        return HttpResponse.json([])

      return HttpResponse.json([
        { job, ref: '2:2:6', word: 'هدى', user_id: owner, page: 299 },
      ])
    }),
  )

  const response = await call('pending_words')

  const body = await response.text()
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('text/event-stream')
  expect(body).toContain(job)
  expect(body).toContain('هدى')
  expect(body).not.toContain(owner)
  expect(body).not.toContain('page')
})

function submission() {
  return {
    job,
    question: 'ما المعنى؟',
    answer: 'الدلالة',
    quote: 'نص عربي للاختبار فقط',
    work: 'كتاب',
    position: 'ص ١',
    passage: '31400000-0000-4000-8000-000000000003',
  }
}

it('returns an unchecked explanation for the queued reference only once', async () => {
  connect()
  const writes: unknown[] = []
  server.use(
    http.get(queue, () =>
      HttpResponse.json([{ job, ref: '2:2:6', word: 'هدى' }]),
    ),
    http.patch(queue, async ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        params.get('job') !== `eq.${job}` ||
        params.get('user_id') !== `eq.${owner}` ||
        params.get('suggestion') !== 'is.null' ||
        !params.get('deadline')?.startsWith('gt.')
      )
        return HttpResponse.json([])

      writes.push(await request.json())

      return HttpResponse.json(writes.length === 1 ? [{ job }] : [])
    }),
  )

  const first = await call('submit_word', submission())
  const repeat = await call('submit_word', submission())

  expect(await first.text()).toContain('review')
  expect(writes[0]).toMatchObject({
    suggestion: {
      version: 2,
      type: 'explanation',
      data: { ref: '2:2', phrase: 'هدى' },
      answer: 'الدلالة',
      sources: [
        { locator: `ص ١ · https://qaf.ai/ar/passages/${submission().passage}` },
      ],
    },
  })
  expect(await repeat.text()).toContain('closed')
})
