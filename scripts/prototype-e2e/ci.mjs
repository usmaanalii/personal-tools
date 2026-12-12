import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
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
    changedSince: (base) => {
      execFileSync('git', ['merge-base', '--is-ancestor', base, sha], {
        stdio: 'ignore',
      })

      return execFileSync(
        'git',
        ['diff', '--no-renames', '--name-only', '-z', base, sha],
        { encoding: 'utf8' },
      )
        .split('\0')
        .filter(Boolean)
    },
  },
)

appendFileSync(env.GITHUB_OUTPUT, `e2e=${selected}\n`)
console.log(selected ? 'Prototype E2E selected.' : 'Prototype E2E unaffected.')
