import { project } from './config.mjs'

const next = project('next')
const prototypeOrigin = 'https://usmaanalii.github.io'
const environmentKey = 'ACCOUNT_DELETION_ENABLED'

function client(origin, token) {
  if (!token) throw new Error('Production setup credentials are unavailable')

  return async (path, { method = 'GET', body } = {}) => {
    const response = await fetch(new URL(path, origin), {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) {
      throw new Error(
        `${new URL(origin).hostname} ${method} failed (HTTP ${response.status})`,
      )
    }
    return response
  }
}

async function verifySupabase() {
  const projectUrl = 'https://igcpdfceijwqescflyub.supabase.co'
  if (new URL(process.env.VITE_SUPABASE_URL).origin !== projectUrl) {
    throw new Error('Production Supabase project identity mismatch')
  }

  const preflight = await fetch(
    new URL('/functions/v1/account-deletion/v1/intents', projectUrl),
    {
      method: 'OPTIONS',
      headers: {
        origin: prototypeOrigin,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,apikey,content-type',
      },
      signal: AbortSignal.timeout(15_000),
    },
  )
  if (
    preflight.status !== 204 ||
    preflight.headers.get('access-control-allow-origin') !== prototypeOrigin
  ) {
    throw new Error(
      `The production function did not accept the Prototype preflight (HTTP ${preflight.status})`,
    )
  }
  console.log('Production account deletion accepts the Prototype preflight.')
}

async function configureVercel() {
  const api = client('https://api.vercel.com', process.env.VERCEL_TOKEN)
  const path = `/v10/projects/${next.projectId}/env`
  const team = new URLSearchParams({ teamId: next.teamId })
  const { envs } = await (await api(`${path}?${team}`)).json()
  const existing = envs.find(
    ({ key, target }) =>
      key === environmentKey && target?.includes('production'),
  )
  if (existing && (existing.type !== 'plain' || existing.target.length !== 1)) {
    throw new Error(
      'The existing deletion flag has a different environment scope or type',
    )
  }

  team.set('upsert', 'true')
  await api(`${path}?${team}`, {
    method: 'POST',
    body: {
      key: environmentKey,
      type: 'plain',
      target: ['production'],
      value: 'true',
    },
  })
  const { envs: updated } = await (
    await api(`${path}?${new URLSearchParams({ teamId: next.teamId })}`)
  ).json()
  if (
    !updated.some(
      ({ key, target }) =>
        key === environmentKey && target?.includes('production'),
    )
  ) {
    throw new Error('Could not verify the Vercel production deletion flag')
  }
  console.log('Next.js production deletion flag saved.')
}

const provider = process.argv[2]
if (process.env.GITHUB_REF !== 'refs/heads/main') {
  throw new Error('Account-deletion configuration requires the main branch')
}

try {
  if (provider === 'supabase') await verifySupabase()
  else if (provider === 'vercel') await configureVercel()
  else throw new Error('Unknown production configuration target')
} catch (error) {
  if (error instanceof TypeError || error instanceof SyntaxError) {
    throw new Error('Could not read the production configuration response')
  }
  throw error
}
