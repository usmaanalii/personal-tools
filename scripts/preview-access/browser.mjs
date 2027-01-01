import { establishBypass } from '../../apps/next-vercel-supabase-app/tests/connection/protection.ts'
import { inspectPreview, requireBinding } from './inspect.mjs'

export function getBrowserOptions(environment) {
  const { VERCEL_AUTOMATION_BYPASS_SECRET: _bypass, ...env } = environment
  const server = env.HTTPS_PROXY ?? env.https_proxy

  return server ? { env, proxy: { server } } : { env }
}

export async function authenticatePreview(context, revision, bypass, github) {
  const {
    cloud,
    reviewedHost,
    reviewedDashboard,
    reviewedDeploymentId,
    environmentId,
  } = revision
  const { hostname, dashboard, githubDeploymentId } = await inspectPreview(
    revision,
    github,
  )
  if (
    hostname !== reviewedHost ||
    dashboard !== reviewedDashboard ||
    githubDeploymentId !== reviewedDeploymentId
  )
    throw new Error(
      'Preview changed. Repeat the manual dashboard and Visit check.',
    )

  requireBinding(cloud, hostname, environmentId)
  const origin = `https://${hostname}`
  if (!bypass) throw new Error(`Missing preview HTTP secret for ${origin}`)

  await establishBypass(
    context,
    origin,
    bypass,
    `https://${reviewedHost}`,
  ).catch(() => {
    throw new Error('Preview authentication failed')
  })

  return origin
}
