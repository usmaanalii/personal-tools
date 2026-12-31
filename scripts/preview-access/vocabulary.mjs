import { hash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { githubRepository } from '../release-shared/github.mjs'
import {
  allPages,
  branchOrigin,
  getAllowedOrigins,
  isPullRevision,
  qaApi,
  repository,
  trustedPull,
} from './sync.mjs'
import { team, vocabularyFlag } from './vercel.mjs'

const project = 'prj_aCJvnluktZnEVpvyR2g4BF7IpeqQ'
const name = 'QURAN_VOCABULARY_ORIGINS'

function vercelApi(token, request) {
  return async (id) => {
    const path = id
      ? `v9/projects/${project}/env/${id}`
      : `v10/projects/${project}/env`
    const method = id ? 'DELETE' : 'GET'
    const response = await request(
      `https://api.vercel.com/${path}?teamId=${team}`,
      {
        method,
        headers: { Authorization: `Bearer ${token}` },
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      },
    )

    if (!response.ok)
      throw new Error(`Vercel ${method} failed (HTTP ${response.status})`)

    if (method === 'GET')
      return response.json().catch(() => {
        throw new Error('Unreadable Vercel inventory')
      })
  }
}

function parseFlag(flag) {
  const { id, gitBranch, comment, target, customEnvironmentIds = [] } = flag
  const [, pr, origin] =
    comment.match(/^qa-vocabulary #([1-9]\d*) (\S+)$/) ?? []
  const number = Number(pr)

  if (
    !Number.isSafeInteger(number) ||
    !branchOrigin.test(origin) ||
    typeof id !== 'string' ||
    !/^[\w-]+$/.test(id) ||
    typeof gitBranch !== 'string' ||
    !gitBranch ||
    gitBranch === 'main' ||
    !Array.isArray(target) ||
    target.length !== 1 ||
    target[0] !== 'preview' ||
    !Array.isArray(customEnvironmentIds) ||
    customEnvironmentIds.length ||
    flag.system ||
    flag.configurationId
  )
    throw new Error('Unsafe vocabulary flag')

  return {
    id,
    gitBranch,
    number,
    origin,
    createdAt: flag.createdAt,
    updatedAt: flag.updatedAt,
  }
}

async function getRegistration(github, flag) {
  const { number, gitBranch, createdAt, updatedAt } = flag
  const pull = await github(`pulls/${number}`)
  const validLifetime =
    Number.isSafeInteger(createdAt) &&
    Number.isSafeInteger(updatedAt) &&
    createdAt <= updatedAt &&
    createdAt >= Date.parse(pull.created_at) &&
    (pull.state === 'open' ||
      (pull.state === 'closed' && updatedAt <= Date.parse(pull.closed_at)))

  if (
    !validLifetime ||
    !trustedPull(pull) ||
    !isPullRevision(pull.number, pull.head.sha) ||
    pull.number !== number ||
    pull.head.ref !== gitBranch ||
    pull.base.ref !== 'main'
  )
    throw new Error(`Unverified vocabulary PR #${number}`)

  return { ...flag, state: pull.state, sha: pull.head.sha }
}

async function getRegistrations(github, vercel) {
  const { envs, pagination } = await vercel()

  if (
    !Array.isArray(envs) ||
    (pagination !== undefined && pagination?.next !== null)
  )
    throw new Error('Incomplete Vercel inventory')

  const flags = envs
    .filter(
      ({ key, comment }) =>
        key === vocabularyFlag && comment?.startsWith('qa-vocabulary'),
    )
    .map(parseFlag)

  if (
    flags.some(
      ({ id, gitBranch }) =>
        envs.filter((env) => env.id === id).length !== 1 ||
        envs.filter(
          (env) => env.key === vocabularyFlag && env.gitBranch === gitBranch,
        ).length !== 1,
    )
  )
    throw new Error('Ambiguous vocabulary flag')

  return Promise.all(flags.map((flag) => getRegistration(github, flag)))
}

async function verifyOwnership(github, { number, origin, gitBranch, sha }) {
  const branch = gitBranch.split('/').map(encodeURIComponent).join('/')
  const [comments, open, refs] = await Promise.all([
    allPages(github, `issues/${number}/comments?`),
    allPages(github, 'pulls?state=open&'),
    github(`git/matching-refs/heads/${branch}`),
  ])
  const rows = comments.flatMap((comment) =>
    getAllowedOrigins(comment, [origin]),
  )

  if (rows.length !== 1 || rows[0].url !== origin)
    throw new Error(`Unverified vocabulary origin for #${number}`)

  if (
    open.some(
      ({ head }) =>
        head.repo?.full_name === repository && head.ref === gitBranch,
    ) ||
    refs.some(
      (ref) => ref.ref === `refs/heads/${gitBranch}` && ref.object.sha !== sha,
    )
  )
    throw new Error(`Vocabulary branch in use after #${number}`)

  const active = await Promise.all(
    open.map((pr) => allPages(github, `issues/${pr.number}/comments?`)),
  )

  if (
    active
      .flat()
      .some((comment) =>
        getAllowedOrigins(comment, [origin]).some((row) => row.url === origin),
      )
  )
    throw new Error(`Vocabulary origin in use after #${number}`)
}

function getOrigins(permanent, entries, removed) {
  const origins = entries
    .filter((entry) => entry !== removed)
    .map((entry) => entry.origin)
    .toSorted()

  return [...permanent, ...origins].join(',') || 'https://disabled.invalid'
}

async function getDigest(qa) {
  const secrets = await qa('secrets')
  const matches = secrets.filter((secret) => secret.name === name)

  if (matches.length !== 1) throw new Error('Expected one QA vocabulary digest')

  return matches[0].value
}

function parsePermanentOrigins(approved) {
  const permanent = approved ? approved.split(',') : []

  for (const origin of permanent) {
    const url = URL.parse(origin)

    if (
      !url ||
      !['https:', 'http:'].includes(url.protocol) ||
      url.origin !== origin
    )
      throw new Error('Invalid permanent vocabulary origin')
  }

  return permanent
}

function getCleanupOrder(permanent, entries, digest) {
  const origins = [...permanent, ...entries.map((entry) => entry.origin)]

  if (new Set(origins).size !== origins.length)
    throw new Error('Ambiguous vocabulary origins')

  const closed = entries.filter(({ state }) => state === 'closed')

  if (digest === hash('sha256', getOrigins(permanent, entries)))
    return { order: closed }

  // A failed DELETE leaves exactly one flag whose origin is already absent.
  const pending = closed.find(
    (entry) => digest === hash('sha256', getOrigins(permanent, entries, entry)),
  )

  if (!pending) throw new Error('Unknown QA vocabulary digest')

  return {
    pending,
    order: [pending, ...closed.filter((entry) => entry !== pending)],
  }
}

export async function cleanVocabulary(github, credentials, request = fetch) {
  const permanent = parsePermanentOrigins(credentials.approved)
  const qa = qaApi(credentials.qa, request)
  const vercel = vercelApi(credentials.vercel, request)
  const read = () =>
    Promise.all([getRegistrations(github, vercel), getDigest(qa)])
  const [entries, digest] = await read()
  const { order, pending } = getCleanupOrder(permanent, entries, digest)

  async function verifyCurrent(entry, remaining, value) {
    await verifyOwnership(github, entry)

    const [current, digest] = await read()

    if (!isDeepStrictEqual(current, remaining))
      throw new Error('Vocabulary registrations changed')

    if (digest !== hash('sha256', value))
      throw new Error('Unexpected QA vocabulary digest')
  }

  for (const [index, entry] of order.entries()) {
    const removed = order.slice(0, index)
    const remaining = entries.filter((other) => !removed.includes(other))
    const value = getOrigins(permanent, remaining, entry)

    if (entry !== pending) {
      await verifyCurrent(entry, remaining, getOrigins(permanent, remaining))
      await qa('secrets', 'POST', [{ name, value }])
    }

    await verifyCurrent(entry, remaining, value)
    await vercel(entry.id)
  }
}

if (import.meta.main) {
  const {
    GITHUB_TOKEN: token,
    SUPABASE_QA_ACCESS_TOKEN: qa,
    VERCEL_PREVIEW_TOKEN: vercel,
    QA_VOCABULARY_PERMANENT_ORIGINS: permanent,
  } = process.env

  if (!token || !qa || !vercel || !permanent)
    throw new Error('Missing vocabulary cleanup configuration')

  await cleanVocabulary(githubRepository(repository, token), {
    qa,
    vercel,
    approved: permanent === 'none' ? '' : permanent,
  })
}
