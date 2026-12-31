import { appendFileSync } from 'node:fs'
import { githubRepository } from '../release-shared/github.mjs'
import { readInventory } from './qa.mjs'
import { getChanges, getPreviews, parseRegistrations } from './sync.mjs'

const project = 'https://bponobzvbmaxxawybiac.supabase.co'

export function getBlockers(files, { versions, functions, catalogue }) {
  const blockers = files.flatMap(({ filename, status }) => {
    if (filename.startsWith('apps/workset/'))
      return ['Verify Workset separately on its owner-only Sites server']

    if (
      /^apps\/prototype\/quran-vocabulary-tracker\/(review\/|library\/|learning-client\.ts$)/.test(
        filename,
      )
    )
      return [
        ...(functions.includes('prototype-quran-vocabulary-tracker')
          ? []
          : ['Missing vocabulary function']),
        ...(catalogue ? [] : ['Missing private catalogue']),
        'Verify VITE_QURAN_VOCABULARY_LEARNING on the deployed build',
      ]

    if (
      filename.startsWith('supabase/functions/') ||
      filename === 'supabase/config.toml'
    )
      return ['Verify QA function revision']
    if (!filename.startsWith('supabase/migrations/')) return []

    const version = filename.match(
      /^supabase\/migrations\/(\d{14})_\w+\.sql$/,
    )?.[1]

    if (!version || status !== 'added') return ['Review migration history']
    if (versions.includes(version)) return []

    return [`Missing migration ${version}`]
  })

  return [...new Set(blockers)]
}

class PreviewProblem extends Error {}
class PreviewPending extends PreviewProblem {}

export function checkDeployment({ origins, deployments }, statuses) {
  const status = statuses.find(({ context }) => context === 'Vercel')

  if (status?.state === 'failure' || status?.state === 'error')
    throw new PreviewProblem('Vercel build failed at this commit')

  if (
    origins.length !== 1 ||
    status?.state !== 'success' ||
    !deployments.includes(status.target_url)
  )
    throw new PreviewPending('Waiting for Vercel at this commit')
}

export function getWarnings(dates, now = Date.now()) {
  return Object.entries(dates).flatMap(([name, date]) => {
    const remaining = Date.parse(date) - now

    if (!Number.isFinite(remaining)) return [`Missing expiry for ${name}`]
    if (remaining <= 0) return [`Expired ${name}`]
    if (remaining <= 14 * 86400000) return [`Rotate ${name} by ${date}`]

    return []
  })
}

export async function checkGoogle(origin, request = fetch) {
  const url = new URL('/auth/v1/authorize', project)
  url.searchParams.set('provider', 'google')
  url.searchParams.set('redirect_to', `${origin}/quran-translation-grammar/`)

  const response = await request(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  })

  if (
    response.status !== 302 ||
    !response.headers
      .get('location')
      ?.startsWith('https://accounts.google.com/')
  )
    throw new PreviewProblem('Google sign-in unavailable')
}

export async function checkReader(origin, request = fetch) {
  const response = await request(
    `${project}/functions/v1/quran-reader/v3/chapters`,
    {
      headers: { Origin: origin },
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    },
  )
  if (
    !response.ok ||
    response.headers.get('access-control-allow-origin') !== origin
  )
    throw new PreviewProblem(`Reader access failed (HTTP ${response.status})`)

  const { items } = await response.json()

  if (
    !Array.isArray(items) ||
    items.length !== 114 ||
    items.some((chapter, index) => chapter?.id !== index + 1)
  )
    throw new PreviewProblem('Expected 114 chapters in order')
}

export async function reportPreviews(previews, inspect) {
  const rows = await Promise.all(
    previews.map(async (preview) => {
      const label = `#${preview.number} ${preview.sha.slice(0, 8)}`

      try {
        const { origin, blockers } = await inspect(preview)
        const result = blockers.length
          ? `Partial. ${blockers.join('. ')}`
          : 'Checks passed'

        return { line: `[${label}](${origin}/) — ${result}`, failed: false }
      } catch (error) {
        const result =
          error instanceof PreviewProblem ? error.message : 'Check failed'

        return {
          line: `${label} — ${result}`,
          failed: !(error instanceof PreviewPending),
        }
      }
    }),
  )

  return {
    lines: rows.map(({ line }) => line),
    failed: rows.some(({ failed }) => failed),
  }
}

export async function inspectPreview(
  preview,
  github,
  inventory,
  request = fetch,
  registrations,
) {
  const {
    sha,
    number,
    origins: [origin],
  } = preview
  const { statuses } = await github(`commits/${sha}/status`)
  checkDeployment(preview, statuses)

  if (
    registrations &&
    !registrations.some(
      (entry) =>
        entry.number === number && entry.sha === sha && entry.origin === origin,
    )
  )
    throw new PreviewPending('Waiting for QA registration')

  const [files] = await Promise.all([
    getChanges(github, number, sha),
    checkReader(origin, request),
    checkGoogle(origin, request),
  ])

  return { origin, blockers: getBlockers(files, inventory) }
}

if (import.meta.main) {
  const env = process.env
  const warnings = getWarnings({
    'QA access': env.QA_ACCESS_EXPIRES_ON,
    'QA checks': env.QA_READ_EXPIRES_ON,
    'QA deployment': env.QA_DEPLOY_EXPIRES_ON,
  })

  warnings.forEach((message) => {
    console.log(`::warning::${message}`)
  })

  const registrations =
    env.GITHUB_ACTIONS === 'true'
      ? parseRegistrations(env.QA_REGISTRATIONS)
      : undefined

  if (!env.GITHUB_TOKEN) throw new Error('Missing GitHub credentials')

  const github = githubRepository('usmaanalii/personal-tools', env.GITHUB_TOKEN)
  const [previews, inventory] = await Promise.all([
    getPreviews(github),
    readInventory(),
  ])
  const { lines, failed } = await reportPreviews(previews, (preview) =>
    inspectPreview(preview, github, inventory, fetch, registrations),
  )
  const summary = [
    '## Shared QA',
    'Checks cover the Vercel commit, Reader catalogue and browser origin, Google redirect and PR migration versions. Confirm sign-in and feature journeys manually.',
    ...warnings,
    ...lines,
  ].join('\n\n')

  console.log(summary)

  if (env.GITHUB_STEP_SUMMARY)
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${summary}\n`)
  if (failed) process.exitCode = 1
}
