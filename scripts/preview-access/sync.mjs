import { hash } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import { githubRepository } from '../release-shared/github.mjs'

export const branchOrigin =
  /^https:\/\/personal-tools-preview-git-[a-z0-9-]+-usyyys-projects\.vercel\.app$/
export const project =
  'https://vercel.com/usyyys-projects/personal-tools-preview'

export const vercelBotId = 35613825

export function getAllowedOrigins({ user, body }, registered) {
  if (user.id !== vercelBotId) return []

  return body.split('\n').flatMap((line) => {
    const [, name, status, link] = line.split('|')

    if (!name?.includes(`[personal-tools-preview](${project})`)) return []

    const url = link?.trim().match(/^\[Preview\]\(([^)]+)\)$/)?.[1]

    if (!branchOrigin.test(url)) return []
    if (status?.includes(`[Ready](${project}/`))
      return [
        { url, deployment: status.match(/(?<!!)\[Ready\]\(([^)]+)\)/)?.[1] },
      ]
    if (!status?.includes(`[Building](${project}/`)) return []

    return registered.includes(url) ? [{ url }] : []
  })
}

export const repository = 'usmaanalii/personal-tools'

export function trustedPull(pull) {
  return (
    pull.head.repo?.full_name === repository &&
    pull.user.type === 'User' &&
    ['OWNER', 'COLLABORATOR', 'MEMBER'].includes(pull.author_association)
  )
}

export async function allPages(github, query, page = 1) {
  const rows = await github(`${query}per_page=100&page=${page}`)

  if (rows.length < 100) return rows

  return rows.concat(await allPages(github, query, page + 1))
}

export function isPullRevision(number, sha) {
  return (
    Number.isSafeInteger(number) &&
    number > 0 &&
    typeof sha === 'string' &&
    /^[a-f0-9]{40}$/.test(sha)
  )
}

function isRegistration(entry) {
  return (
    isPullRevision(entry?.number, entry?.sha) &&
    typeof entry.origin === 'string' &&
    branchOrigin.test(entry.origin)
  )
}

export function parseRegistrations(value) {
  let entries

  try {
    entries = JSON.parse(value)
  } catch {
    throw new Error('Invalid QA registrations')
  }

  if (!Array.isArray(entries) || !entries.every(isRegistration))
    throw new Error('Invalid QA registrations')

  return entries
}

export async function getChanges(github, number, sha) {
  if (!isPullRevision(number, sha))
    throw new Error('Invalid PR number or full commit SHA')

  const files = await allPages(github, `pulls/${number}/files?`)
  const pull = await github(`pulls/${number}`)

  if (
    !trustedPull(pull) ||
    pull.state !== 'open' ||
    pull.base.ref !== 'main' ||
    pull.head.sha !== sha
  )
    throw new Error(
      'Expected trusted open PR targeting main at the selected commit',
    )

  if (pull.changed_files !== files.length)
    throw new Error('Incomplete PR file list')

  return files
}

export async function getPreviews(github, registered = []) {
  const pulls = await allPages(github, 'pulls?state=open&base=main&')

  return Promise.all(
    pulls.filter(trustedPull).map(async ({ number, head }) => {
      const comments = await allPages(github, `issues/${number}/comments?`)
      const rows = comments.flatMap((comment) =>
        getAllowedOrigins(comment, registered),
      )

      const origins = [...new Set(rows.map((row) => row.url))]
      const deployments = rows.map((row) => row.deployment).filter(Boolean)

      return { number, sha: head.sha, origins, deployments }
    }),
  )
}

export async function getPreviewAccess(github, registered = []) {
  const previews = await getPreviews(github, registered)
  const registrations = previews.flatMap(({ number, sha, origins }) =>
    origins.map((origin) => ({ number, sha, origin })),
  )
  const origins = registrations.map(({ origin }) => origin)

  return { registrations, origins: [...new Set(origins)].sort() }
}

const qa = 'https://api.supabase.com/v1/projects/bponobzvbmaxxawybiac'
const callback = '/quran-translation-grammar/'

function managedRedirect(url) {
  return (
    url.endsWith(callback) && branchOrigin.test(url.slice(0, -callback.length))
  )
}

function getRegisteredOrigins(redirects, digest) {
  const origins = redirects
    .filter(managedRedirect)
    .map((url) => url.slice(0, -callback.length))
    .toSorted()

  return hash('sha256', origins.join(',')) === digest ? origins : []
}

export function qaApi(token, request) {
  return async (path, method = 'GET', body) => {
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

    if (method === 'GET')
      return response.json().catch(() => {
        throw new Error(`Unreadable QA ${path}`)
      })
  }
}

export async function syncAccess(github, token, request = fetch) {
  const api = qaApi(token, request)

  const [auth, secrets] = await Promise.all([
    api('config/auth'),
    api('secrets'),
  ])
  const name = 'QF_ALLOWED_ORIGINS'
  const current = secrets.find((secret) => secret.name === name)
  const existing = auth.uri_allow_list
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean)
  const registered = getRegisteredOrigins(existing, current?.value)
  const { origins, registrations } = await getPreviewAccess(github, registered)
  const other = existing.filter((url) => !managedRedirect(url))
  const redirects = other.concat(origins.map((url) => url + callback)).join(',')

  // Two empty entries parse as no origins. Deleting the setting restores the Pages default.
  const value = origins.join(',') || ','
  const authUpdate =
    auth.uri_allow_list !== redirects
      ? api('config/auth', 'PATCH', { uri_allow_list: redirects })
      : undefined
  const readerUpdate =
    current?.value !== hash('sha256', value)
      ? api('secrets', 'POST', [{ name, value }])
      : undefined

  // Finish both cleanup requests before a failure releases the workflow lock.
  const results = await Promise.all(
    [authUpdate, readerUpdate].map((update) =>
      update?.catch((error) => ({ error })),
    ),
  )
  const failures = results.filter(Boolean).map(({ error }) => error)

  if (failures.length === 1) throw failures[0]
  if (failures.length > 1) {
    throw new AggregateError(failures, 'Both QA access updates failed')
  }

  return registrations
}

if (import.meta.main) {
  const { GITHUB_TOKEN, SUPABASE_QA_ACCESS_TOKEN } = process.env

  if (!GITHUB_TOKEN || !SUPABASE_QA_ACCESS_TOKEN) {
    throw new Error('Missing QA workflow credentials')
  }

  const registrations = await syncAccess(
    githubRepository(repository, GITHUB_TOKEN),
    SUPABASE_QA_ACCESS_TOKEN,
  )

  if (process.env.GITHUB_OUTPUT)
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `registrations=${JSON.stringify(registrations)}\n`,
    )
}
