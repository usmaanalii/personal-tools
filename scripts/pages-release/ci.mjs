import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import {
  changedPaths,
  reportComparison,
} from '../release-shared/comparison.mjs'
import { githubRepository } from '../release-shared/github.mjs'
import { reportPrototypeTests } from '../release-shared/prototype-tests.mjs'
import { verifiedBase } from '../release-shared/verification-history.mjs'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'
import { releaseBackend } from './backend.mjs'
import { isCurrentMain, latestAttempt, verifyCurrentMain } from './github.mjs'
import { canPublish, selectRelease } from './policy.mjs'
import { verifyHostedFunction } from './smoke.mjs'

const env = process.env
const revision = {
  ref: env.GITHUB_REF,
  attempt: env.GITHUB_RUN_ATTEMPT,
  sha: env.GITHUB_SHA,
  event: env.GITHUB_EVENT_NAME,
}
const github = githubRepository(env.GITHUB_REPOSITORY, env.GH_TOKEN)
async function supabaseMetadata(url, token, allowMissing) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  })
  if (allowMissing && response.status === 404) return null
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

async function isEligibleForProduction() {
  if (revision.event !== 'push') {
    await assertCurrent()

    return true
  }

  const current = await isCurrentMain(revision, github)

  if (!current)
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      'Superseded push. Skipping production.\n',
    )

  return current
}

async function selectProduction() {
  if (!(await isEligibleForProduction())) return null

  return selectRelease(
    {
      manual: revision.event === 'workflow_dispatch',
      forceBackend: env.FORCE_BACKEND === 'true',
      revision: revision.sha,
    },
    {
      filesAt: (sha) =>
        execFileSync('git', ['ls-tree', '-r', '--name-only', '-z', sha], {
          encoding: 'utf8',
        }).split('\0'),
      latest: (environment) => latestAttempt(environment, github),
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
}

function reportRelease({ functions, pages }) {
  appendFileSync(
    env.GITHUB_OUTPUT,
    `backend=${functions.length > 0}\nbackend_functions=${JSON.stringify(functions)}\npages=${pages}\n`,
  )

  const targets = functions.map(({ slug }) => slug).join(', ')
  const summary = `Edge Functions selected: ${targets || 'none'}. Pages selected: ${pages}.`
  console.log(summary)

  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${summary}\n`)
  }
}

async function recheckRelease() {
  const result = await selectProduction()

  if (!result) {
    appendFileSync(env.GITHUB_OUTPUT, 'eligible=false\n')
    return
  }

  if (result.pages && env.BUILT_PAGES !== 'true') {
    throw new Error('Missing verified Pages artifact. Start a fresh release.')
  }

  const verified = JSON.parse(env.VERIFIED_FUNCTIONS)
  const unverified = result.functions.find(
    (target) => !verified.some((item) => isDeepStrictEqual(item, target)),
  )

  if (unverified) {
    throw new Error(
      `Unverified Edge Function ${unverified.slug}. Start a fresh release.`,
    )
  }

  reportRelease(result)
  appendFileSync(env.GITHUB_OUTPUT, 'eligible=true\n')
}

async function select() {
  const result = (await selectProduction()) ?? { functions: [], pages: false }
  const push = revision.event === 'push'
  const base = push
    ? ((await verifiedBase(
        github,
        env.GITHUB_RUN_ID,
        'deploy-pages.yml',
        'verification / playwright',
      )) ?? (await verifiedBase(github, env.GITHUB_RUN_ID, 'e2e.yml')))
    : null
  const paths = push ? changedPaths({ base, revision: revision.sha }) : null
  const { tasks, reason } = verificationPlan(paths)
  const backendRequired = result.functions.length > 0
  const release = backendRequired || result.pages
  const quality = release || tasks.has('pages') || tasks.has('functions')
  const browser = push && tasks.has('prototype')
  const e2e = push && (browser || tasks.has('functions'))
  const qualitySuites =
    quality && (release || browser || tasks.has('functions'))
  appendFileSync(
    env.GITHUB_OUTPUT,
    `quality=${quality}\nquality_suites=${qualitySuites}\nbrowser=${browser}\ne2e=${e2e}\n`,
  )
  for (const task of ['pages', 'prototype', 'functions', 'database']) {
    const selectedByRelease =
      task === 'pages' ? result.pages : task !== 'database' && release
    const selected = tasks.has(task) || selectedByRelease
    appendFileSync(env.GITHUB_OUTPUT, `verify_${task}=${selected}\n`)
    reportComparison({
      task: `Main verification / ${task}`,
      base,
      revision: revision.sha,
      paths,
      reason: selectedByRelease
        ? 'Required by the selected production release.'
        : reason,
      selected,
      summary: env.GITHUB_STEP_SUMMARY,
    })
  }

  if (browser) {
    reportPrototypeTests(paths, env.GITHUB_STEP_SUMMARY, env.GITHUB_OUTPUT)
  }

  reportRelease(result)
}

async function backend() {
  const projectRef = env.SUPABASE_PROJECT_REF
  const publicUrl = env.VITE_SUPABASE_URL
  const accessToken = env.SUPABASE_ACCESS_TOKEN
  const summary = (line) => appendFileSync(env.GITHUB_STEP_SUMMARY, `${line}\n`)
  const functions = JSON.parse(env.BACKEND_FUNCTIONS)
  summary(
    `### Supabase release\n\nCommit ${revision.sha}. Run ${env.GITHUB_RUN_ID}, attempt ${revision.attempt}.\n`,
  )
  await releaseBackend(
    { projectRef, publicUrl, accessToken, functions },
    {
      assertCurrent: async () => {
        await assertCurrent()
        execFileSync('docker', ['info'], { stdio: 'ignore' })
      },
      version: async (slug, { allowMissing = false, verifyJwt } = {}) => {
        const data = await supabaseMetadata(
          `https://api.supabase.com/v1/projects/${projectRef}/functions/${slug}`,
          accessToken,
          allowMissing,
        )
        if (data === null && allowMissing) return null
        if (
          data?.slug !== slug ||
          !Number.isSafeInteger(data.version) ||
          data.version < 1
        ) {
          throw new Error(`Invalid hosted metadata for ${slug}`)
        }
        if (
          !allowMissing &&
          (data.status !== 'ACTIVE' || data.verify_jwt !== verifyJwt)
        ) {
          throw Object.assign(
            new Error(`Invalid hosted metadata for ${slug}`),
            {
              version: data.version,
            },
          )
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
      record: (slug, version, outcome) => {
        const release =
          version === undefined ? slug : `${slug} version ${version}`
        const result =
          outcome === 'verified'
            ? `verified deployment ${revision.sha} in run ${env.GITHUB_RUN_ID}`
            : outcome

        summary(`- ${release}: ${result}`)
      },
      smoke: async (slug) => {
        try {
          const checks = await verifyHostedFunction(slug, publicUrl)
          if (!checks.length) return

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
    case 'eligible':
      await recheckRelease()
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
