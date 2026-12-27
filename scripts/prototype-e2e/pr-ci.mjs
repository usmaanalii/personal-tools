import { appendFileSync } from 'node:fs'
import {
  changedPaths,
  reportComparison,
} from '../release-shared/comparison.mjs'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'
import { reportPrototypeTests } from '../release-shared/prototype-tests.mjs'

const env = process.env
const base = env.PULL_REQUEST_BASE_SHA
const revision = env.GITHUB_SHA
const paths = changedPaths({ base, revision, pullRequest: true })
const { tasks, reason } = verificationPlan(paths)

for (const task of ['prototype', 'functions', 'pages', 'database']) {
  const selected =
    tasks.has(task) || (task === 'database' && tasks.has('functions'))
  appendFileSync(env.GITHUB_OUTPUT, `${task}=${selected}\n`)
  reportComparison({
    task,
    base,
    revision,
    paths,
    reason,
    selected,
    summary: env.GITHUB_STEP_SUMMARY,
  })
}

if (tasks.has('prototype')) {
  reportPrototypeTests(paths, env.GITHUB_STEP_SUMMARY, env.GITHUB_OUTPUT)
}
