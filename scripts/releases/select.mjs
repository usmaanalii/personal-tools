import { appendFileSync, readFileSync } from 'node:fs'
import {
  changedPaths,
  reportComparison,
} from '../release-shared/comparison.mjs'
import { githubRepository } from '../release-shared/github.mjs'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'
import { workflowComparison } from '../release-shared/workflow-comparison.mjs'
import { projects } from './config.mjs'
import { selectProjectWork } from './selection.mjs'

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
const sha = process.env.GITHUB_SHA
const repository = process.env.GITHUB_REPOSITORY
if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^[a-f0-9]{40}$/.test(sha))
  throw new Error('Invalid repository or commit')

const github = githubRepository(repository, process.env.GH_TOKEN)

// Use each project's last successful environment deployment, rather than just
// push.before: failed, superseded and skipped runs must not lose pending changes.
async function baseline(config) {
  if (process.env.GITHUB_EVENT_NAME !== 'push') return null
  const deployments = await github(
    `deployments?environment=${encodeURIComponent(config.environment)}&per_page=30`,
  )
  for (const deployment of deployments) {
    const statuses = await github(
      `deployments/${deployment.id}/statuses?per_page=100`,
    )
    if (statuses.some((status) => status.state === 'success'))
      return deployment.sha
  }
  return null
}

const env = process.env
const isPullRequest = env.GITHUB_EVENT_NAME === 'pull_request'
const verification = await workflowComparison(
  env,
  github,
  'next-app.yml',
  event.pull_request?.base?.sha,
)
const { reason } = verificationPlan(verification.paths)
const selectedProjects = []
for (const config of projects()) {
  let production
  if (!isPullRequest) {
    try {
      const base = await baseline(config)
      production = changedPaths({ base, revision: sha })
    } catch {
      production = null
      console.error(
        `Release comparison unavailable for ${config.key}; running its checks and release gates.`,
      )
    }
  }
  const { quality, release } = selectProjectWork(config, {
    verification: verification.paths,
    production,
  })
  reportComparison({
    task: `${config.key} quality`,
    revision: sha,
    ...verification,
    reason: release ? 'Required by the selected production release.' : reason,
    selected: quality,
    summary: env.GITHUB_STEP_SUMMARY,
  })
  if (quality)
    selectedProjects.push({
      key: config.key,
      environment: config.environment,
      node: config.node,
      root: config.root,
      release,
    })
}

appendFileSync(
  process.env.GITHUB_OUTPUT,
  `matrix=${JSON.stringify({ include: selectedProjects })}\nany=${selectedProjects.length > 0}\n`,
)
