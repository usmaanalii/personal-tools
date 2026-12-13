import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import {
  changedPaths,
  reportComparison,
} from '../release-shared/comparison.mjs'
import { githubRepository } from '../release-shared/github.mjs'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'
import { projects } from './config.mjs'
import { selectProjects } from './selection.mjs'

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

const selected = []
for (const config of projects()) {
  let paths = null
  const isPullRequest = process.env.GITHUB_EVENT_NAME === 'pull_request'
  let base
  if (isPullRequest) {
    base = event.pull_request?.base?.sha
    paths = changedPaths({ base, revision: sha, pullRequest: true })
  } else {
    try {
      base = await baseline(config)
      if (base && /^[a-f0-9]{40}$/.test(base)) {
        const output = execFileSync(
          'git',
          ['diff', '--name-only', '-z', base, sha],
          { encoding: 'utf8' },
        )
        paths = output.split('\0').filter(Boolean)
      }
    } catch {
      console.error(
        `Change detection unavailable for ${config.key}; running all its checks and release gates.`,
      )
    }
  }
  const plan = isPullRequest ? verificationPlan(paths) : null
  const affected =
    isPullRequest && config.key === 'next'
      ? plan.tasks.has('next')
      : selectProjects([config], paths).length > 0
  if (isPullRequest) {
    reportComparison({
      task: `${config.key} quality`,
      base,
      revision: sha,
      paths,
      reason: plan.reason,
      selected: affected,
      summary: process.env.GITHUB_STEP_SUMMARY,
    })
  }
  if (affected)
    selected.push({
      key: config.key,
      environment: config.environment,
      node: config.node,
    })
}
appendFileSync(
  process.env.GITHUB_OUTPUT,
  `matrix=${JSON.stringify({ include: selected })}\nany=${selected.length > 0}\n`,
)
