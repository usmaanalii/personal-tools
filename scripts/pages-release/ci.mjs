import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import {
  changedPaths,
  reportComparison,
} from '../release-shared/comparison.mjs'
import { githubRepository } from '../release-shared/github.mjs'
import { verifiedBase } from '../release-shared/verification-history.mjs'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'
import { releaseBackend } from './backend.mjs'
import { verifyCurrentMain } from './github.mjs'
import { canPublish, selectRelease } from './policy.mjs'
import { verifyHostedBackend } from './smoke.mjs'

const env = process.env
const fixture = 'test/140-s3-cutover-verify'
if (env.GITHUB_REF !== `refs/heads/${fixture}`) {
  throw new Error('This rehearsal only runs on its disposable branch.')
}
const revision = {
  ref: 'refs/heads/main',
  attempt: env.GITHUB_RUN_ATTEMPT,
  sha: env.GITHUB_SHA,
  event: env.GITHUB_EVENT_NAME,
}
const repository = githubRepository(env.GITHUB_REPOSITORY, env.GH_TOKEN)
const github = (path) =>
  repository(
    path
      .replace('git/ref/heads/main', `git/ref/heads/${fixture}`)
      .replace('branch=main', `branch=${encodeURIComponent(fixture)}`),
  )
async function supabaseMetadata(url, token) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok)
    throw new Error(`Release API request failed (HTTP ${response.status})`)
  return response.json()
}

function assertCurrent() {
  return verifyCurrentMain(revision, github)
}

function deployDiagnostic(error) {
  if (error.code === 'ETIMEDOUT') return 'timeout'
  if (error.code === 'ENOENT') return 'CLI executable unavailable'
  const stderr = error.stderr?.toString() ?? ''
  const exit = Number.isInteger(error.status) ? `, exit ${error.status}` : ''
  if (/\b(401|403|unauthori[sz]ed|forbidden)\b/i.test(stderr))
    return `authorization${exit}`
  if (/\b(docker|bundl(?:e|ing))\b/i.test(stderr))
    return `bundle or Docker failure${exit}`
  return `CLI failure${exit}`
}

async function select() {
  await assertCurrent()
  const push = revision.event === 'push'
  const base = push
    ? ((await verifiedBase(
        github,
        env.GITHUB_RUN_ID,
        'deploy-pages.yml',
        'playwright',
      )) ?? (await verifiedBase(github, env.GITHUB_RUN_ID, 'e2e.yml')))
    : null
  const paths = push ? changedPaths({ base, revision: revision.sha }) : null
  const { tasks, reason } = verificationPlan(paths)
  const result = await selectRelease(
    {
      manual: revision.event === 'workflow_dispatch',
      forceBackend: env.FORCE_BACKEND === 'true',
      revision: revision.sha,
    },
    {
      latest: () => ({
        sha: '222dfc57469cf3f86121d42e75f6bba4748d9526',
        state: 'success',
      }),
      readAt: (sha, path) =>
        execFileSync('git', ['show', `${sha}:${path}`], {
          encoding: 'utf8',
        }),
      changedSince: (base) => {
        const paths = changedPaths({ base, revision: revision.sha })
        if (paths === null) throw new Error('No comparable release baseline')
        return paths
      },
    },
  )
  const release = result.backend || result.pages
  const quality = release || tasks.has('pages') || tasks.has('functions')
  const browser = push && tasks.has('prototype')
  const e2e = push && (browser || tasks.has('functions'))
  const qualitySuites =
    quality && (release || browser || tasks.has('functions'))
  appendFileSync(
    env.GITHUB_OUTPUT,
    `quality=${quality}\nquality_suites=${qualitySuites}\nbrowser=${browser}\ne2e=${e2e}\nbackend=${result.backend}\npages=${result.pages}\n`,
  )
  for (const task of ['pages', 'prototype', 'functions']) {
    const selected = release || tasks.has(task)
    appendFileSync(env.GITHUB_OUTPUT, `verify_${task}=${selected}\n`)
    reportComparison({
      task: `Main verification / ${task}`,
      base,
      revision: revision.sha,
      paths,
      reason: release ? 'Required by the selected production release.' : reason,
      selected,
      summary: env.GITHUB_STEP_SUMMARY,
    })
  }
  console.log(
    `Release selection: backend=${result.backend}, pages=${result.pages}`,
  )
}

async function backend() {
  const projectRef = env.SUPABASE_PROJECT_REF
  const publicUrl = env.VITE_SUPABASE_URL
  const accessToken = env.SUPABASE_ACCESS_TOKEN
  const summary = (line) => appendFileSync(env.GITHUB_STEP_SUMMARY, `${line}\n`)
  await releaseBackend(
    { projectRef, publicUrl, accessToken },
    {
      assertCurrent: async () => {
        await assertCurrent()
        execFileSync('docker', ['info'], { stdio: 'ignore' })
        summary(
          `### Supabase release\n\nCommit ${revision.sha}. Run ${env.GITHUB_RUN_ID}, attempt ${revision.attempt}.\n`,
        )
      },
      version: async (slug, { requirePublic = false } = {}) => {
        const data = await supabaseMetadata(
          `https://api.supabase.com/v1/projects/${projectRef}/functions/${slug}`,
          accessToken,
        )
        if (
          data.slug !== slug ||
          (requirePublic &&
            (data.status !== 'ACTIVE' || data.verify_jwt !== false)) ||
          !Number.isSafeInteger(data.version) ||
          data.version < 1
        ) {
          throw new Error(`Invalid hosted metadata for ${slug}`)
        }
        return data.version
      },
      deploy: (slug) => {
        const result = spawnSync(
          'supabase',
          ['functions', 'deploy', slug, `--remote=${projectRef}`, '--yes'],
          {
            stdio: ['ignore', 'ignore', 'pipe'],
            encoding: 'utf8',
            timeout: 300_000,
          },
        )
        if (result.error || result.status !== 0) {
          throw new Error(
            `Supabase deploy failed for ${slug} (${deployDiagnostic(result.error ?? result)}). Check live versions before recovery.`,
          )
        }
        return result.stderr
          .split(/\r?\n/)
          .includes(`No change found in Function: ${slug}`)
      },
      record: (slug, version) => summary(`- ${slug} version ${version}`),
      smoke: async () => {
        try {
          const checks = await verifyHostedBackend(publicUrl)
          summary(
            `\nHosted smoke passed\n\n${checks.map((label) => `- ${label}`).join('\n')}`,
          )
        } catch (error) {
          summary(`\n${error.message}`)
          throw error
        }
      },
    },
  )
}

try {
  switch (process.argv[2]) {
    case 'select':
      await select()
      break
    case 'backend':
      await backend()
      break
    case 'current':
      await assertCurrent()
      break
    case 'gate':
      if (
        !canPublish({
          selection: env.SELECTION_RESULT,
          build: env.BUILD_RESULT,
          required: env.BACKEND_REQUIRED,
          backend: env.BACKEND_RESULT,
        })
      )
        throw new Error('Pages publication is blocked by the release gate.')
      break
    default:
      throw new Error('Unknown release command')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
