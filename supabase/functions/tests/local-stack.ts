import { execFileSync } from 'node:child_process'
import { basename } from 'node:path'
import { z } from 'zod'

const cwd = z.string().min(1).parse(process.env['TEST_WORKDIR'])
const project = z
  .string()
  .regex(/^pt[a-f0-9]{8}$/)
  .parse(process.env['TEST_PROJECT'])

if (basename(cwd) !== project) throw new Error('Wrong local project')

const status = execFileSync('supabase', ['status', '-o', 'json'], {
  cwd,
  encoding: 'utf8',
  timeout: 30000,
  stdio: ['ignore', 'pipe', 'ignore'],
})
const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = z
  .object({
    API_URL: z.literal('http://127.0.0.1:54321'),
    ANON_KEY: z.string().min(1),
    SERVICE_ROLE_KEY: z.string().min(1),
  })
  .parse(JSON.parse(status))

export function request(
  path: string,
  token?: string,
  method = 'GET',
  body?: unknown,
) {
  return fetch(API_URL + path, {
    method,
    headers: {
      apikey: ANON_KEY,
      ...(token && { authorization: `Bearer ${token}` }),
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
}

export async function createUser() {
  const credentials = {
    email: `${crypto.randomUUID()}@example.test`,
    password: crypto.randomUUID(),
  }
  const response = await fetch(API_URL + '/auth/v1/admin/users', {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ...credentials, email_confirm: true }),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })

  if (!response.ok)
    throw new Error(`Local user creation failed: ${response.status}`)

  return credentials
}

export async function signIn(
  credentials: Awaited<ReturnType<typeof createUser>>,
) {
  const response = await request(
    '/auth/v1/token?grant_type=password',
    undefined,
    'POST',
    credentials,
  )

  if (!response.ok) throw new Error(`Local sign-in failed: ${response.status}`)

  const { access_token: token, user } = z
    .object({
      access_token: z.string(),
      user: z.object({ id: z.uuid(), email_confirmed_at: z.string() }),
    })
    .parse(await response.json())
  const payload = z.string().min(1).parse(token.split('.')[1])
  const claims: unknown = JSON.parse(
    Buffer.from(payload, 'base64url').toString(),
  )
  const { session_id: sessionId } = z
    .object({ session_id: z.uuid() })
    .parse(claims)

  return { token, userId: user.id, sessionId }
}

function sql(input: string) {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'supabase_db_' + project,
      'psql',
      '-XqAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
    ],
    {
      input,
      encoding: 'utf8',
      timeout: 30000,
    },
  ).trim()
}

export function getIntent(id: string) {
  const row = sql(`select json_build_object(
    'expired', expires_at <= now(), 'hasVerifier', verifier is not null,
    'claimed', claimed_at is not null, 'active', account_deletion.session_active(account_id, session_id),
    'state', md5(row_to_json(i)::text)
  ) from account_deletion.intents i where id = '${z.uuid().parse(id)}'`)

  return z
    .object({
      expired: z.boolean(),
      hasVerifier: z.boolean(),
      claimed: z.boolean(),
      active: z.boolean(),
      state: z.string(),
    })
    .parse(JSON.parse(row))
}

export async function createIntent() {
  const user = await createUser()
  const session = await signIn(user)
  const id = crypto.randomUUID()

  sql(`insert into account_deletion.intents(id, account_id, session_id, expires_at, verifier)
    values ('${id}', '${session.userId}', '${session.sessionId}', now() + interval '10 minutes', repeat('a', 64))`)

  const before = getIntent(id)

  if (!before.active || before.expired || before.claimed || !before.hasVerifier)
    throw new Error('Expected an active unclaimed intent')

  return { user, session, id, before }
}
