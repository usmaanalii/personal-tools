import { appendFileSync } from 'node:fs'
import { changedPaths, reportComparison } from './comparison.mjs'
import { githubRepository } from './github.mjs'
import { verifiedBase } from './verification-history.mjs'
import { verificationPlan } from './verification-inputs.mjs'

const env = process.env
const pullRequest = env.GITHUB_EVENT_NAME === 'pull_request'
const push = env.GITHUB_EVENT_NAME === 'push'
const github = githubRepository(env.GITHUB_REPOSITORY, env.GH_TOKEN)
const base = push
  ? await verifiedBase(github, env.GITHUB_RUN_ID, 'lint.yml')
  : env.PULL_REQUEST_BASE_SHA
const paths =
  push || pullRequest
    ? changedPaths({ base, revision: env.GITHUB_SHA, pullRequest })
    : null
const { tasks, reason } = verificationPlan(paths)
for (const task of ['biome', 'ruff']) {
  const selected = tasks.has(task)
  appendFileSync(env.GITHUB_OUTPUT, `${task}=${selected}\n`)
  reportComparison({
    task,
    base,
    revision: env.GITHUB_SHA,
    paths,
    reason,
    selected,
    summary: env.GITHUB_STEP_SUMMARY,
  })
}
