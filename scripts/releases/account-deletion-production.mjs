import { project } from './config.mjs'

const next = project('next')
const playground = 'https://usmaanalii.github.io/personal-tools/quran/'
const callback = new URL('/auth/account-deletion/callback', next.productionUrl)
  .href
const intentPattern = '\\?deletion_intent=????????-????-????-????-????????????'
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

async function configureSupabase() {
  const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_REF: ref } =
    process.env
  const projectUrl = 'https://igcpdfceijwqescflyub.supabase.co'
  if (
    ref !== 'igcpdfceijwqescflyub' ||
    new URL(process.env.VITE_SUPABASE_URL).origin !== projectUrl
  ) {
    throw new Error('Production Supabase project identity mismatch')
  }

  const api = client('https://api.supabase.com', token)
  const configPath = `/v1/projects/${ref}/config/auth`
  const secretsPath = `/v1/projects/${ref}/secrets`
  const { uri_allow_list: current } = await (await api(configPath)).json()
  if (current !== null && typeof current !== 'string') {
    throw new Error('Supabase returned an unexpected redirect allowlist')
  }

  const entries = (current ?? '').split(',').filter(Boolean)
  const required = [playground, callback].map((url) => url + intentPattern)
  const missing = required.filter((entry) => !entries.includes(entry))
  if (missing.length) {
    await api(configPath, {
      method: 'PATCH',
      body: { uri_allow_list: [...entries, ...missing].join(',') },
    })
  }

  await api(secretsPath, {
    method: 'POST',
    body: [
      { name: 'ACCOUNT_DELETION_PLAYGROUND_CALLBACK', value: playground },
      { name: 'ACCOUNT_DELETION_NEXT_CALLBACK', value: callback },
    ],
  })

  const { uri_allow_list: saved } = await (await api(configPath)).json()
  if (
    typeof saved !== 'string' ||
    ![...entries, ...required].every((entry) =>
      saved.split(',').includes(entry),
    )
  ) {
    throw new Error(
      'Could not verify the saved account-deletion redirect allowlist',
    )
  }

  const origin = new URL(playground).origin
  const preflight = await fetch(
    new URL('/functions/v1/account-deletion', projectUrl),
    {
      method: 'OPTIONS',
      headers: {
        origin,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,apikey,content-type',
      },
      signal: AbortSignal.timeout(15_000),
    },
  )
  if (
    preflight.status !== 204 ||
    preflight.headers.get('access-control-allow-origin') !== origin
  ) {
    throw new Error(
      'The production function has not verified the Playground origin',
    )
  }
  console.log(
    'Production deletion callbacks and Playground preflight verified.',
  )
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
  if (provider === 'supabase') await configureSupabase()
  else if (provider === 'vercel') await configureVercel()
  else throw new Error('Unknown production configuration target')
} catch (error) {
  if (error instanceof TypeError || error instanceof SyntaxError) {
    throw new Error('Could not read the production configuration response')
  }
  throw error
}
