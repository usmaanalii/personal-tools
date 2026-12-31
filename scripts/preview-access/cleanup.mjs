import { hash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { githubRepository } from '../release-shared/github.mjs'
import { cleanupFeatures } from './cleanup-features.mjs'
import {
  allPages,
  branchOrigin,
  getAllowedOrigins,
  isPullRevision,
  qaApi,
  repository,
  trustedPull,
} from './sync.mjs'
import { team } from './vercel.mjs'

const project = 'prj_aCJvnluktZnEVpvyR2g4BF7IpeqQ'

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

function parseFlag(flag, marker) {
  const { id, gitBranch, comment, target, customEnvironmentIds = [] } = flag
  const [, pr, origin] =
    comment.slice(marker.length).match(/^ #([1-9]\d*) (\S+)$/) ?? []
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
    throw new Error('Unsafe preview flag')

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
    throw new Error(`Unverified PR #${number}`)

  return { ...flag, state: pull.state, sha: pull.head.sha }
}

async function getRegistrations(github, vercel, feature) {
  const { envs, pagination } = await vercel()

  if (
    !Array.isArray(envs) ||
    (pagination !== undefined && pagination?.next !== null)
  )
    throw new Error('Incomplete Vercel inventory')

  const marker = `qa-${feature.id}`
  const flags = envs
    .filter(
      ({ key, comment }) => key === feature.flag && comment?.startsWith(marker),
    )
    .map((flag) => parseFlag(flag, marker))

  if (
    flags.some(
      ({ id, gitBranch }) =>
        envs.filter((env) => env.id === id).length !== 1 ||
        envs.filter(
          (env) => env.key === feature.flag && env.gitBranch === gitBranch,
        ).length !== 1,
    )
  )
    throw new Error('Ambiguous preview flag')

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
    throw new Error(`Unverified origin for #${number}`)

  if (
    open.some(
      ({ head }) =>
        head.repo?.full_name === repository && head.ref === gitBranch,
    ) ||
    refs.some(
      (ref) => ref.ref === `refs/heads/${gitBranch}` && ref.object.sha !== sha,
    )
  )
    throw new Error(`Preview branch in use after #${number}`)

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
    throw new Error(`Preview origin in use after #${number}`)
}

function getOrigins({ permanent, emptyValue }, entries, removed) {
  const origins = entries
    .filter((entry) => entry !== removed)
    .map((entry) => entry.origin)
    .toSorted()

  return [...permanent, ...origins].join(',') || emptyValue
}

async function getDigest(qa, name) {
  const secrets = await qa('secrets')
  const matches = secrets.filter((secret) => secret.name === name)

  if (matches.length !== 1) throw new Error('Expected one QA digest')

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
      throw new Error('Invalid permanent origin')
  }

  return permanent
}

function getCleanupOrder(policy, entries, digest) {
  const origins = [...policy.permanent, ...entries.map((entry) => entry.origin)]

  if (new Set(origins).size !== origins.length)
    throw new Error('Ambiguous preview origins')

  const closed = entries.filter(({ state }) => state === 'closed')

  if (digest === hash('sha256', getOrigins(policy, entries)))
    return { order: closed }

  // A failed DELETE leaves exactly one flag whose origin is already absent.
  const pending = closed.find(
    (entry) => digest === hash('sha256', getOrigins(policy, entries, entry)),
  )

  if (!pending) throw new Error('Unknown QA digest')

  return {
    pending,
    order: [pending, ...closed.filter((entry) => entry !== pending)],
  }
}

async function cleanFeature(github, env, request, feature) {
  const prefix = `QA_${feature.id.toUpperCase()}`

  if (env[`${prefix}_CLEANUP`] !== 'true') return

  const approved = env[`${prefix}_PERMANENT_ORIGINS`]

  if (!approved || !env.SUPABASE_QA_ACCESS_TOKEN || !env.VERCEL_PREVIEW_TOKEN)
    throw new Error('Missing cleanup configuration')

  const { secret: name, emptyValue } = feature

  if (typeof emptyValue !== 'string' || !emptyValue.trim())
    throw new Error('Missing empty-list value')

  const permanent = parsePermanentOrigins(approved === 'none' ? '' : approved)
  const policy = { permanent, emptyValue }
  const qa = qaApi(env.SUPABASE_QA_ACCESS_TOKEN, request)
  const vercel = vercelApi(env.VERCEL_PREVIEW_TOKEN, request)
  const read = () =>
    Promise.all([
      getRegistrations(github, vercel, feature),
      getDigest(qa, name),
    ])
  const [entries, digest] = await read()
  const { order, pending } = getCleanupOrder(policy, entries, digest)

  async function verifyCurrent(entry, remaining, value) {
    await verifyOwnership(github, entry)

    const [current, digest] = await read()

    if (!isDeepStrictEqual(current, remaining))
      throw new Error('Preview registrations changed')

    if (digest !== hash('sha256', value))
      throw new Error('Unexpected QA digest')
  }

  for (const [index, entry] of order.entries()) {
    const removed = order.slice(0, index)
    const remaining = entries.filter((other) => !removed.includes(other))
    const value = getOrigins(policy, remaining, entry)

    if (entry !== pending) {
      await verifyCurrent(entry, remaining, getOrigins(policy, remaining))
      await qa('secrets', 'POST', [{ name, value }])
    }

    await verifyCurrent(entry, remaining, value)
    await vercel(entry.id)
  }
}

export async function cleanPreviews(
  github,
  env,
  request = fetch,
  features = cleanupFeatures,
) {
  for (const key of ['id', 'flag', 'secret']) {
    const names = features.map((feature) => feature[key].toUpperCase())

    if (new Set(names).size !== features.length)
      throw new Error(`Conflicting preview features share the same ${key}`)
  }

  // Finish one feature's provider writes before reading the next inventory.
  const results = await Array.fromAsync(features, (feature) =>
    cleanFeature(github, env, request, feature).catch(
      (error) => `${feature.id}: ${error.message}`,
    ),
  )
  const failures = results.filter(Boolean)

  if (failures.length) throw new Error(failures.join('\n'))
}

if (import.meta.main) {
  const { GITHUB_TOKEN } = process.env

  if (!GITHUB_TOKEN) throw new Error('Missing GitHub token')

  await cleanPreviews(githubRepository(repository, GITHUB_TOKEN), process.env)
}
