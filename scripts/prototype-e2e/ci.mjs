import { appendFileSync } from 'node:fs'
import {
  changedPaths,
  reportComparison,
} from '../release-shared/comparison.mjs'
import { githubRepository } from '../release-shared/github.mjs'
import { selectPrototypeE2e } from './selection.mjs'

const env = process.env
const sha = env.GITHUB_SHA

if (!sha || !/^[a-f0-9]{40}$/.test(sha)) {
  throw new Error('Invalid Prototype E2E checkout revision')
}

const selected = await selectPrototypeE2e(
  {
    event: env.GITHUB_EVENT_NAME,
    pullRequestBase: env.PULL_REQUEST_BASE_SHA,
    runId: env.GITHUB_RUN_ID,
  },
  {
    github: githubRepository(env.GITHUB_REPOSITORY, env.GH_TOKEN),
    changedSince: (base) =>
      changedPaths({
        base,
        revision: sha,
        pullRequest: env.GITHUB_EVENT_NAME === 'pull_request',
      }),
    report: ({ base, paths, tasks, reason }) => {
      for (const task of ['prototype', 'functions', 'database']) {
        const selected = tasks.has(task)
        appendFileSync(env.GITHUB_OUTPUT, `verify_${task}=${selected}\n`)
        reportComparison({
          task: `Prototype verification / ${task}`,
          revision: sha,
          base,
          paths,
          reason,
          selected,
          summary: env.GITHUB_STEP_SUMMARY,
        })
      }
    },
  },
)

appendFileSync(env.GITHUB_OUTPUT, `e2e=${selected}\n`)
