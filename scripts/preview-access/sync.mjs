import { hash } from 'node:crypto'
import { githubRepository } from '../release-shared/github.mjs'

const branchOrigin =
  /^https:\/\/personal-tools-preview-git-[a-z0-9-]+-usyyys-projects\.vercel\.app$/
const project = 'https://vercel.com/usyyys-projects/personal-tools-preview'

function readyOrigins({ user, body }) {
  if (user.id !== 35613825) return []

  return body.split('\n').flatMap((line) => {
    const [, name, status, link] = line.split('|')

    if (!name?.includes(`[personal-tools-preview](${project})`)) return []
    if (!status?.includes(`[Ready](${project}/`)) return []

    const url = link?.trim().match(/^\[Preview\]\(([^)]+)\)$/)?.[1]

    return branchOrigin.test(url) ? [url] : []
  })
}

const repository = 'usmaanalii/personal-tools'

function trustedPull(pull) {
  return (
    pull.head.repo?.full_name === repository &&
    pull.user.type === 'User' &&
    ['OWNER', 'COLLABORATOR', 'MEMBER'].includes(pull.author_association)
  )
}

async function allPages(github, query, page = 1) {
  const rows = await github(`${query}per_page=100&page=${page}`)

  if (rows.length < 100) return rows

  return rows.concat(await allPages(github, query, page + 1))
}

export async function getPreviewOrigins(github) {
  const pulls = await allPages(github, 'pulls?state=open&base=main&')
  const comments = await Promise.all(
    pulls
      .filter(trustedPull)
      .map(({ number }) => allPages(github, `issues/${number}/comments?`)),
  )
  const origins = comments.flat().flatMap(readyOrigins)

  return [...new Set(origins)].sort()
}

const qa = 'https://api.supabase.com/v1/projects/bponobzvbmaxxawybiac'
const callback = '/quran-translation-grammar/'

function managedRedirect(url) {
  return (
    url.endsWith(callback) && branchOrigin.test(url.slice(0, -callback.length))
  )
}

export async function syncAccess(github, token, request = fetch) {
  const origins = await getPreviewOrigins(github)

  async function api(path, method = 'GET', body) {
    const response = await request(`${qa}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    })

    if (!response.ok) {
      throw new Error(`QA ${method} ${path} failed (HTTP ${response.status})`)
    }

    if (method === 'GET') return response.json()
  }

  const [auth, secrets] = await Promise.all([
    api('config/auth'),
    api('secrets'),
  ])
  const other = auth.uri_allow_list
    .split(',')
    .map((url) => url.trim())
    .filter((url) => url && !managedRedirect(url))
  const redirects = other.concat(origins.map((url) => url + callback)).join(',')

  if (auth.uri_allow_list !== redirects) {
    await api('config/auth', 'PATCH', { uri_allow_list: redirects })
  }

  // Two empty entries parse as no origins. Deleting the setting restores the Pages default.
  const value = origins.join(',') || ','
  const name = 'QF_ALLOWED_ORIGINS'
  const current = secrets.find((secret) => secret.name === name)

  if (current?.value !== hash('sha256', value)) {
    await api('secrets', 'POST', [{ name, value }])
  }
}

if (import.meta.main) {
  const { GITHUB_TOKEN, SUPABASE_QA_ACCESS_TOKEN } = process.env

  if (!GITHUB_TOKEN || !SUPABASE_QA_ACCESS_TOKEN) {
    throw new Error('Missing QA workflow credentials')
  }

  await syncAccess(
    githubRepository(repository, GITHUB_TOKEN),
    SUPABASE_QA_ACCESS_TOKEN,
  )
}
