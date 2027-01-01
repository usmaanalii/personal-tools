import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import {
  isPullRevision,
  project,
  repository,
  trustedPull,
  vercelBotId,
} from './sync.mjs'

const secret = 'VERCEL_AUTOMATION_BYPASS_SECRET'
const deploymentHost =
  /^personal-tools-preview-[a-z0-9]{9}-usyyys-projects\.vercel\.app$/

export function readCloudStatus() {
  if (!process.stdin.isTTY) {
    try {
      return JSON.parse(readFileSync(0, 'utf8'))
    } catch {
      // Never include status input in diagnostics.
    }
  }
  throw new Error('Pass fresh environment_status metadata on stdin')
}

// The trusted caller records capture time. Cloud enforces the actual network restriction.
export function requireBinding(cloud, hostname, environmentId) {
  const age = Date.now() - cloud?.capturedAt
  if (
    !environmentId ||
    cloud?.environment_id !== environmentId ||
    !Number.isSafeInteger(cloud.capturedAt) ||
    age < 0 ||
    age > 60_000 ||
    !cloud.spec_revision ||
    cloud.spec_revision !== cloud.observed_spec_revision ||
    cloud.observations_current !== true ||
    cloud.network_policy?.state !== 'enforced' ||
    !Array.isArray(cloud.secrets)
  )
    throw new Error('Check current Cloud observations and network enforcement')

  const bindings = cloud.secrets.filter(
    (entry) =>
      entry.name === secret || entry.target?.environment_variable === secret,
  )
  const [binding] = bindings
  const domains = binding?.target?.allowed_domains
  if (
    bindings.length !== 1 ||
    binding.name !== secret ||
    binding.state !== 'ready' ||
    binding.target?.environment_variable !== secret ||
    !Array.isArray(domains) ||
    domains.length !== 1 ||
    typeof domains[0] !== 'string' ||
    !deploymentHost.test(domains[0]) ||
    domains[0] !== hostname
  )
    throw new Error(
      'Restrict the personal HTTP secret to one exact preview hostname',
    )
}

async function getPublicRecord(path) {
  const response = await fetch(
    `https://api.github.com/repos/${repository}/${path}`,
    {
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    },
  )

  if (!response.ok)
    throw new Error(`GitHub preview lookup failed (HTTP ${response.status})`)

  return response.json()
}

class PreviewPending extends Error {}

export async function inspectPreview(
  { number, sha },
  github = getPublicRecord,
) {
  if (!isPullRevision(number, sha)) throw new Error('Invalid PR number or SHA')

  const pull = await github(`pulls/${number}`)

  if (
    !trustedPull(pull) ||
    pull.number !== number ||
    pull.head.sha !== sha ||
    pull.base.ref !== 'main' ||
    (pull.state !== 'open' && pull.merged !== true)
  )
    throw new Error('Expected a trusted PR head targeting main')

  const [statuses, deployments] = await Promise.all([
    github(`commits/${sha}/statuses`),
    github(`deployments?sha=${sha}&environment=Preview`),
  ])
  const commit = statuses.find(({ context }) => context === 'Vercel')

  if (
    commit?.creator?.id !== vercelBotId ||
    !commit.target_url?.startsWith(`${project}/`) ||
    !/^[a-zA-Z0-9]+$/.test(commit.target_url.slice(project.length + 1))
  )
    throw new Error('No successful preview for this team and project')

  if (commit.state === 'pending')
    throw new PreviewPending('Vercel preview pending')
  if (commit.state !== 'success') throw new Error('Vercel preview failed')

  const [deployment] = deployments

  if (
    !Number.isSafeInteger(deployment?.id) ||
    deployment.sha !== sha ||
    deployment.environment !== 'Preview' ||
    deployment.production_environment !== false
  )
    throw new Error('Missing preview for PR commit')

  const [status] = await github(`deployments/${deployment.id}/statuses`)

  if ([deployment, status].some((entry) => entry?.creator?.id !== vercelBotId))
    throw new Error('Untrusted preview publisher')

  if (['queued', 'pending', 'in_progress'].includes(status.state))
    throw new PreviewPending('Vercel preview pending')
  if (status.state !== 'success') throw new Error('Inactive preview')

  const origin = status.environment_url
  if (
    typeof origin !== 'string' ||
    !origin.startsWith('https://') ||
    !deploymentHost.test(origin.slice('https://'.length)) ||
    status.environment !== 'Preview' ||
    status.target_url !== origin
  )
    throw new Error('Expected an immutable project preview URL')

  return {
    number,
    sha,
    dashboard: commit.target_url,
    githubDeploymentId: deployment.id,
    hostname: new URL(origin).hostname,
  }
}

// Only discovery may wait. Recheck the PR head on every attempt.
export async function waitForPreview(revision, github, pause = delay) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await inspectPreview(revision, github)
    } catch (error) {
      if (!(error instanceof PreviewPending) || attempt >= 5) throw error
      await pause(30_000)
    }
  }
}

if (import.meta.main) {
  if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET)
    throw new Error('Unset the preview HTTP secret during discovery')

  const [, , number, sha] = process.argv
  const plan = await waitForPreview({ number: Number(number), sha })
  console.log(
    JSON.stringify(
      {
        manualCheck:
          'Compare the Ready dashboard source and Visit hostname. Replace the sole HTTP secret domain manually if needed.',
        ...plan,
      },
      null,
      2,
    ),
  )
}
