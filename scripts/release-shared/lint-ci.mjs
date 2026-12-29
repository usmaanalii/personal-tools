import { appendFileSync } from 'node:fs'
import { reportComparison } from './comparison.mjs'
import { githubRepository } from './github.mjs'
import { verificationPlan } from './verification-inputs.mjs'
import { workflowComparison } from './workflow-comparison.mjs'

const env = process.env
const github = githubRepository(env.GITHUB_REPOSITORY, env.GH_TOKEN)
const { base, paths } = await workflowComparison(
  env,
  github,
  'lint.yml',
  env.PULL_REQUEST_BASE_SHA,
)
const { tasks, reason } = verificationPlan(paths)
for (const task of ['biome', 'ruff', 'qa_workflows']) {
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
