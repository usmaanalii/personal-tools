import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import {
  changedPaths,
  reportComparison,
} from '../release-shared/comparison.mjs'
import { githubRepository } from '../release-shared/github.mjs'
import { verifiedBase } from '../release-shared/verification-history.mjs'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'
import { verifyCurrentMain } from './github.mjs'
import { selectRelease } from './policy.mjs'

const env = process.env
const branch = 'test/140-s3-release-queue'
if (env.GITHUB_REF !== `refs/heads/${branch}`) {
  throw new Error('The queue rehearsal must run on its disposable branch.')
}
const repository = githubRepository(env.GITHUB_REPOSITORY, env.GH_TOKEN)
const sha = env.GITHUB_SHA
const manual = env.GITHUB_EVENT_NAME === 'workflow_dispatch'
const inspect = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

async function requireCurrentRehearsalRevision() {
  await verifyCurrentMain(
    {
      ref: 'refs/heads/main',
      sha,
      attempt: env.GITHUB_RUN_ATTEMPT,
      event: env.GITHUB_EVENT_NAME,
    },
    () => repository(`git/ref/heads/${branch}`),
  )
}

await requireCurrentRehearsalRevision()
if (process.argv[2] === 'select') {
  const baseline = await verifiedBase(
    (path) =>
      repository(
        path.replace('branch=main', `branch=${encodeURIComponent(branch)}`),
      ),
    env.GITHUB_RUN_ID,
    'deploy-pages.yml',
  )
  const compare = (base) => changedPaths({ base, revision: sha })
  const paths = manual ? null : compare(baseline)
  const { tasks, reason } = verificationPlan(paths)

  // The first fixture commit stands in for each last verified deployment.
  // Only the validation baseline comes from real workflow history.
  const deployment = inspect([
    'log',
    '--diff-filter=A',
    '--format=%H',
    '--',
    'scripts/pages-release/rehearse.mjs',
  ])
  const release = await selectRelease(
    { manual, forceBackend: env.FORCE_BACKEND === 'true', revision: sha },
    {
      latest: () => ({ state: 'success', sha: deployment }),
      changedSince: (base) => {
        const changed = compare(base)
        if (changed === null)
          throw new Error('No comparable deployment fixture')
        // Rehearsal driver edits do not represent changes to the deployed source.
        return changed.filter(
          (path) =>
            path !== '.github/workflows/deploy-pages.yml' &&
            path !== 'scripts/pages-release/rehearse.mjs',
        )
      },
      readAt: (base, path) => inspect(['show', `${base}:${path}`]),
    },
  )

  for (const task of ['prototype', 'functions', 'pages']) {
    const selected = release.pages || release.backend || tasks.has(task)
    appendFileSync(env.GITHUB_OUTPUT, `${task}=${selected}\n`)
    reportComparison({
      task,
      base: baseline,
      revision: sha,
      paths,
      selected,
      reason,
      summary: env.GITHUB_STEP_SUMMARY,
    })
  }
  appendFileSync(
    env.GITHUB_OUTPUT,
    `backend=${release.backend}\npublish=${release.pages}\n`,
  )
  console.log(
    `Simulated deployment baseline ${deployment}. Release selection backend=${release.backend} pages=${release.pages}.`,
  )
}
