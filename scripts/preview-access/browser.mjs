import { establishBypass } from '../../apps/next-vercel-supabase-app/tests/connection/protection.ts'
import {
  isPullRevision,
  project,
  repository,
  trustedPull,
  vercelBotId,
} from './sync.mjs'

export function getBrowserOptions(environment) {
  const { VERCEL_AUTOMATION_BYPASS_SECRET: _bypass, ...env } = environment
  const server = env.HTTPS_PROXY ?? env.https_proxy

  return server ? { env, proxy: { server } } : { env }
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

export async function authenticatePreview(
  context,
  { number, sha },
  bypass,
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
    commit?.state !== 'success' ||
    !commit.target_url?.startsWith(`${project}/`)
  )
    throw new Error('No successful preview for this team and project')

  const [deployment] = deployments

  if (
    deployment?.sha !== sha ||
    deployment.environment !== 'Preview' ||
    deployment.production_environment !== false
  )
    throw new Error('Missing preview for PR commit')

  const [status] = await github(`deployments/${deployment.id}/statuses`)

  if (
    [commit, deployment, status].some(
      (entry) => entry?.creator?.id !== vercelBotId,
    )
  )
    throw new Error('Untrusted preview publisher')

  if (status.state !== 'success') throw new Error('Inactive preview')

  const origin = status.environment_url

  if (
    !/^https:\/\/personal-tools-preview-[a-z0-9]{9}-usyyys-projects\.vercel\.app$/.test(
      origin,
    )
  )
    throw new Error('Expected an immutable project preview URL')

  if (!bypass) throw new Error(`Missing preview HTTP secret for ${origin}`)

  await establishBypass(context, origin, bypass, origin).catch(() => {
    throw new Error('Preview authentication failed')
  })

  return origin
}
