import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const identity = { id: 'fixture-reader', email: 'reader@example.test' }
const fixtureTokens = {
  access_token: 'fixture-access',
  refresh_token: 'fixture-refresh',
  expires_in: 3600,
  token_type: 'bearer',
  user: identity,
}

async function readBody(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  return Buffer.concat(chunks).toString()
}

async function readJson(request) {
  return JSON.parse(await readBody(request))
}

async function exchange(request, response) {
  const body = await readJson(request)
  const { auth_code: code, code_verifier: verifier } = body
  const challenge = createHash('sha256')
    .update(verifier ?? '')
    .digest('base64url')
  if (code !== challenge) {
    response.writeHead(400).end(JSON.stringify({ code: 'bad_code_verifier' }))
    return
  }
  response.end(JSON.stringify(fixtureTokens))
}

async function refresh(request, response) {
  const { refresh_token: token } = await readJson(request)
  if (token !== fixtureTokens.refresh_token) {
    response
      .writeHead(400)
      .end(JSON.stringify({ code: 'refresh_token_not_found' }))
    return
  }

  response.end(JSON.stringify(fixtureTokens))
}

const testMail = new Map()

async function deliverLink(request, response, redirect) {
  const { email, code_challenge: challenge } = await readJson(request)
  if (redirect !== 'http://127.0.0.1:3100/auth/callback' || !challenge) {
    response.writeHead(400).end()
    return
  }
  const callback = new URL(redirect)
  callback.searchParams.set('code', challenge)
  testMail.set(email, callback.href)
  response.end('{}')
}

const deletionIntents = new Map()

const deletionPath = '/functions/v1/account-deletion/v1/intents'

async function beginDeletion(request, response) {
  const body = await readJson(request)
  if (body.app !== 'next' || Object.keys(body).length !== 1) {
    response.writeHead(400).end()
    return
  }

  const intent = randomUUID()
  deletionIntents.set(intent, 'sent')
  response.writeHead(201).end(JSON.stringify({ status: 'sent', intent }))
}

async function verifyDeletion(request, response, intent) {
  const body = await readJson(request)
  if (body.code !== 'fixture-proof' || Object.keys(body).length !== 1) {
    response.writeHead(409).end()
    return
  }

  deletionIntents.set(intent, 'verified')
  response.end(JSON.stringify({ status: 'verified' }))
}

async function accountDeletion(request, response, pathname) {
  if (pathname === deletionPath) return beginDeletion(request, response)

  const [, intent, action] = pathname.slice(deletionPath.length).split('/')
  const stage = deletionIntents.get(intent)

  if (stage === 'sent' && action === 'verify')
    return verifyDeletion(request, response, intent)

  if (await readBody(request)) {
    response.writeHead(400).end()
    return
  }

  if (stage && action === 'cancel') {
    deletionIntents.delete(intent)
    response.end(JSON.stringify({ status: 'cancelled' }))
    return
  }
  if (stage === 'verified' && action === 'confirm') {
    deletionIntents.delete(intent)
    response.writeHead(204).end()
    return
  }
  response.writeHead(409).end()
}

function authorize(url, response) {
  const redirect = url.searchParams.get('redirect_to')

  if (redirect !== 'http://127.0.0.1:3100/auth/callback') {
    response.writeHead(400).end()
    return
  }

  const callback = new URL(redirect)
  callback.searchParams.set('code', url.searchParams.get('code_challenge'))
  response.writeHead(303, { Location: callback.href }).end()
}

function takeLink(email, response) {
  const link = testMail.get(email)

  if (!link) {
    response.writeHead(404).end()
    return
  }

  testMail.delete(email)
  response.end(JSON.stringify({ link }))
}

// Test-only upstream: the production Next route still performs real HTTP.
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost:54329')
  response.setHeader('Content-Type', 'application/json')
  if (request.url === '/health') {
    response.end(JSON.stringify({ ok: true }))
    return
  }
  if (url.pathname === '/auth/v1/authorize') return authorize(url, response)

  const respond =
    url.searchParams.get('grant_type') === 'refresh_token' ? refresh : exchange

  if (url.pathname === '/auth/v1/token') {
    void respond(request, response).catch(() => response.writeHead(400).end())
    return
  }
  if (url.pathname === '/auth/v1/otp' && request.method === 'POST') {
    void deliverLink(
      request,
      response,
      url.searchParams.get('redirect_to'),
    ).catch(() => response.writeHead(400).end())
    return
  }
  if (url.pathname === '/test/email-link')
    return takeLink(url.searchParams.get('email'), response)

  const authenticated =
    request.headers.authorization === 'Bearer fixture-access'

  if (
    authenticated &&
    request.method === 'POST' &&
    (url.pathname === deletionPath ||
      url.pathname.startsWith(`${deletionPath}/`))
  ) {
    void accountDeletion(request, response, url.pathname).catch(() =>
      response.writeHead(400).end(),
    )
    return
  }
  if (authenticated && url.pathname === '/auth/v1/user') {
    response.end(JSON.stringify(identity))
    return
  }
  if (authenticated && url.pathname === '/auth/v1/logout') {
    response.writeHead(204).end()
    return
  }
  if (
    request.url !== '/functions/v1/quran-reader/v3/chapters' ||
    request.method !== 'GET'
  ) {
    response.writeHead(404).end()
    return
  }
  if (request.headers.apikey !== 'sb_publishable_e2e_fixture') {
    response
      .writeHead(401)
      .end(JSON.stringify({ error: 'Invalid fixture key' }))
    return
  }
  if (request.headers.origin !== undefined) {
    response.writeHead(403).end()
    return
  }
  response.end(
    JSON.stringify({
      items: [
        {
          id: 1,
          name: 'Al-Fatihah',
          arabic: 'الفاتحة',
          meaning: 'The Opening',
          verses: 7,
          place: 'Meccan',
        },
        ...Array.from({ length: 113 }, (_, index) => ({
          id: index + 2,
          name: `Chapter ${index + 2}`,
          arabic: 'البقرة',
          meaning: 'Fixture chapter',
          verses: 20,
          place: 'Meccan',
        })),
      ],
    }),
  )
})

server.listen(54329, '127.0.0.1')
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close())
}
