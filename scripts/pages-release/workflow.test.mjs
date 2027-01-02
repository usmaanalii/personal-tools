import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { load } from 'js-yaml'
import { getCollectionRun } from '../prototype-e2e/run-collection.mjs'

function readReleaseWorkflow(file = 'deploy-pages.yml') {
  return load(readFileSync(`.github/workflows/${file}`, 'utf8'))
}

test('every manual scenario selects Vitest and Playwright files for its expected routes or fallback', () => {
  const { jobs } = readReleaseWorkflow('prototype-collections.yml')

  for (const { changes, expected } of jobs.verify.strategy.matrix.include) {
    const inputs = changes.split(/\s+/)

    const { vitest, playwright } = getCollectionRun(inputs, expected)

    assert.ok(vitest.length > 0, changes)
    assert.ok(playwright.length > 0, changes)
  }
})

test('passes the publication gate when the versioned deletion preflight is available', () => {
  const endpoint = 'https://igcpdfceijwqescflyub.supabase.co'
  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `
      import { http, HttpResponse } from 'msw'
      import { setupServer } from 'msw/node'
      const server = setupServer(
        http.options('${endpoint}/functions/v1/account-deletion', () =>
          new HttpResponse(null, { status: 404 })),
        http.options('${endpoint}/functions/v1/account-deletion/v1/intents', ({ request }) =>
          request.headers.get('origin') === 'https://usmaanalii.github.io' &&
          request.headers.get('access-control-request-method') === 'POST'
            ? new HttpResponse(null, {
              status: 204,
              headers: { 'access-control-allow-origin': 'https://usmaanalii.github.io' },
            })
            : new HttpResponse(null, { status: 403 })),
      )
      server.listen({ onUnhandledFrame: 'error' })
      process.argv[2] = 'supabase'
      try { await import('./scripts/releases/account-deletion-production.mjs') }
      finally { server.close() }
      `,
    ],
    {
      env: {
        ...process.env,
        GITHUB_REF: 'refs/heads/main',
        VITE_SUPABASE_URL: endpoint,
      },
      encoding: 'utf8',
    },
  )

  assert.equal(result.status, 0, result.stderr)
})

test('forwards only the Supabase production token and confines its use to the protected backend step', () => {
  const { verification, production } = readReleaseWorkflow().jobs
  const release = load(readFileSync(production.uses, 'utf8'))
  const { backend } = release.jobs
  const token = `\${{ secrets.SUPABASE_ACCESS_TOKEN }}`

  const consumers = Object.values(release.jobs)
    .flatMap((job) => job.steps ?? [])
    .filter((step) =>
      JSON.stringify(step).includes('secrets.SUPABASE_ACCESS_TOKEN'),
    )

  assert.deepEqual(production.secrets, { SUPABASE_ACCESS_TOKEN: token })
  assert.equal(
    release.on.workflow_call.secrets.SUPABASE_ACCESS_TOKEN.required,
    true,
  )
  assert.notEqual(verification.secrets, 'inherit')
  assert.doesNotMatch(JSON.stringify(verification), /SUPABASE_ACCESS_TOKEN/)
  assert.equal(release.jobs.hosted.secrets, undefined)
  assert.equal(backend.environment, 'supabase-production')
  assert.equal(consumers.length, 1)
  assert.ok(backend.steps.includes(consumers[0]))
  assert.equal(consumers[0].env.SUPABASE_ACCESS_TOKEN, token)
})

test('configures policy contact details for the main-branch Pages build', () => {
  const { jobs } = readReleaseWorkflow()
  const verification = load(readFileSync(jobs.verification.uses, 'utf8'))
  const { build } = verification.jobs
  const artifact = load(readFileSync(build.uses, 'utf8'))
  const pullRequest = load(
    readFileSync('.github/workflows/pr-verification.yml', 'utf8'),
  )
  const contactSteps = artifact.jobs.prototype.steps.filter(
    ({ env }) => env?.PROTOTYPE_POLICY_CONTACT,
  )

  assert.equal(
    jobs.verification.secrets.prototype_policy_contact,
    `\${{ github.ref == 'refs/heads/main' && (secrets.PROTOTYPE_POLICY_CONTACT || secrets.PLAYGROUND_POLICY_CONTACT) || '' }}`,
  )
  assert.equal(
    build.secrets.prototype_policy_contact,
    `\${{ secrets.prototype_policy_contact }}`,
  )
  assert.equal(pullRequest.jobs.pages.secrets, undefined)
  assert.deepEqual(
    contactSteps.map(({ env }) => env.PROTOTYPE_POLICY_CONTACT),
    [`\${{ secrets.prototype_policy_contact }}`],
  )
})

test('keeps private Hifz alerts off outside opted-in main builds and out of Storybook', () => {
  const { prototype } = readReleaseWorkflow('pages-artifact.yml').jobs
  const enabled = prototype.steps.filter(({ env }) => env?.VITE_HIFZ_EVENTS)

  assert.deepEqual(
    enabled.map(({ name, env }) => [name, env.VITE_HIFZ_EVENTS]),
    [
      [
        'Build Prototype for Pages',
        `\${{ github.ref == 'refs/heads/main' && vars.VITE_HIFZ_EVENTS == 'true' && 'true' || 'false' }}`,
      ],
    ],
  )
})

test('enables hosted Mushaf build and checks only when main has a hosted URL', () => {
  const { hosted: checks } = readReleaseWorkflow('pages-production.yml').jobs
  const { jobs } = load(readFileSync(checks.uses, 'utf8'))
  const { build: site } = readReleaseWorkflow('pages-verification.yml').jobs
  const artifact = load(readFileSync(site.uses, 'utf8'))
  const build = artifact.jobs.prototype.steps.find(
    ({ env }) => env?.VITE_MUSHAF_READER_HOSTED_URL,
  )
  const hosted = jobs.verify.steps.find(({ run }) =>
    run?.endsWith(' pnpm test:pages'),
  )

  assert.equal(
    build.env.VITE_MUSHAF_READER_HOSTED_URL,
    `\${{ github.ref == 'refs/heads/main' && vars.MUSHAF_READER_HOSTED_URL || '' }}`,
  )
  assert.equal(
    hosted.env.VITE_MUSHAF_READER_HOSTED_URL,
    `\${{ vars.MUSHAF_READER_HOSTED_URL }}`,
  )
})

test('disables the retired Mushaf deployment target in Supabase configuration', () => {
  const configuration = readFileSync('supabase/config.toml', 'utf8')

  const retiredTarget = configuration
    .split(/^\[/m)
    .find((section) => section.startsWith('functions.quran-mushaf]'))

  assert.ok(
    retiredTarget,
    'The retired Mushaf slug needs an explicit disabled target',
  )
  assert.match(retiredTarget, /^enabled\s*=\s*false\s*$/m)
})

function runBackend(
  t,
  {
    deployScript = 'printf "%s\\n" "$3" >> "$DEPLOYED"',
    readerJwtAfterDeploy = false,
    existingReaderIsPublic = false,
    functions = [{ slug: 'quran-reader', verifyJwt: false }],
    absent = [],
    vocabularyStatus = 404,
  } = {},
) {
  const cwd = mkdtempSync(join(tmpdir(), 'pages-release-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const deployed = join(cwd, 'deployed')
  const summary = join(cwd, 'summary')
  const project = 'abcdefghijklmnopqrst'
  const sha = 'a'.repeat(40)
  writeFileSync(deployed, '')
  writeFileSync(join(cwd, 'docker'), '#!/bin/sh\nexit 0\n', { mode: 0o700 })
  writeFileSync(join(cwd, 'supabase'), `#!/bin/sh\n${deployScript}\n`, {
    mode: 0o700,
  })
  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `
    import { readFileSync } from "node:fs";
    import { http, HttpResponse } from "msw";
    import { setupServer } from "msw/node";
    const server = setupServer(
      http.get("https://api.github.com/repos/example/site/git/ref/heads/main", () =>
        HttpResponse.json({ object: { sha: "${sha}" } })),
      http.get("https://api.supabase.com/v1/projects/${project}/functions/:slug", ({ params }) => {
        const { slug } = params;
        const updated = readFileSync(process.env.DEPLOYED, "utf8").split("\\n").includes(slug);
        if (!updated && ${JSON.stringify(absent)}.includes(slug))
          return new HttpResponse(null, { status: 404 });
        return HttpResponse.json({
          slug, status: updated || ${existingReaderIsPublic} ? "ACTIVE" : "THROTTLED",
          verify_jwt: ${readerJwtAfterDeploy} || (!updated && !${existingReaderIsPublic}), version: updated ? 17 : 16,
        });
      }),
      http.get("https://${project}.supabase.co/functions/v1/quran-reader/chapters", () =>
        new HttpResponse(null, { status: 503 })),
    );
    server.use(
      http.post("https://${project}.supabase.co/functions/v1/prototype-quran-vocabulary-tracker", () =>
        HttpResponse.json({ code: "ROUTE_NOT_FOUND" }, {
          status: ${vocabularyStatus},
          headers: {
            "Access-Control-Allow-Origin": "https://usmaanalii.github.io",
            "Cache-Control": "no-store",
            "Content-Type": "application/problem+json",
          },
        })),
      http.all("https://${project}.supabase.co/functions/v1/prototype-quran-vocabulary-tracker/v1/me/learned-words*", ({ request }) => {
        const headers = {
          "Access-Control-Allow-Origin": "https://usmaanalii.github.io",
          "Cache-Control": "no-store",
        };
        if (request.method === "OPTIONS") {
          return new HttpResponse(null, { status: 204, headers: {
            ...headers,
            "Access-Control-Allow-Methods": request.headers.get("Access-Control-Request-Method"),
            "Access-Control-Allow-Headers": "authorization, apikey, content-type",
          } });
        }
        return HttpResponse.json({ type: "about:blank", status: 401, code: "AUTHENTICATION_REQUIRED" }, {
          status: 401,
          headers: { ...headers, "Content-Type": "application/problem+json" },
        });
      }),
    );
    server.listen({ onUnhandledFrame: "error" });
    process.argv[2] = "backend";
    try { await import("./scripts/pages-release/ci.mjs"); }
    finally { server.close(); }
  `,
    ],
    {
      env: {
        PATH: `${cwd}:${process.env.PATH}`,
        DEPLOYED: deployed,
        GITHUB_STEP_SUMMARY: summary,
        GITHUB_REF: 'refs/heads/main',
        GITHUB_RUN_ATTEMPT: '1',
        GITHUB_EVENT_NAME: 'workflow_dispatch',
        GITHUB_SHA: sha,
        GITHUB_RUN_ID: '42',
        GITHUB_REPOSITORY: 'example/site',
        GH_TOKEN: 'fixture-github-token',
        BACKEND_FUNCTIONS: JSON.stringify(functions),
        SUPABASE_PROJECT_REF: project,
        VITE_SUPABASE_URL: `https://${project}.supabase.co`,
        SUPABASE_ACCESS_TOKEN: 'fixture-supabase-token',
      },
      encoding: 'utf8',
    },
  )
  return { result, deployed, summary, sha }
}

test('deploys a new target and reports verification for each selected version', (t) => {
  const learning = 'daily-digest'
  const second = 'archive-export'
  const { result, deployed, summary, sha } = runBackend(t, {
    absent: [learning],
    functions: [
      { slug: learning, verifyJwt: false },
      { slug: second, verifyJwt: false },
    ],
  })

  assert.equal(result.status, 0, result.stderr)
  assert.equal(readFileSync(deployed, 'utf8'), `${learning}\n${second}\n`)
  const report = readFileSync(summary, 'utf8')
  for (const slug of [learning, second]) {
    assert.ok(
      report.includes(
        `${slug} version 17: verified deployment ${sha} in run 42`,
      ),
    )
  }
})

test('fails verification when the retired hosted vocabulary root still responds successfully', (t) => {
  const slug = 'prototype-quran-vocabulary-tracker'
  const { result, summary } = runBackend(t, {
    functions: [{ slug, verifyJwt: false }],
    vocabularyStatus: 200,
  })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /Hosted smoke failed: Retired vocabulary root/)
  assert.match(
    readFileSync(summary, 'utf8'),
    new RegExp(`${slug} version 17.*verification failed`),
  )
})

test('reports a partial backend failure and leaves later targets unattempted', (t) => {
  const first = 'daily-digest'
  const failed = 'archive-export'
  const later = 'report-preview'
  const { result, deployed, summary } = runBackend(t, {
    deployScript: `test "$3" != '${failed}' || exit 1
printf "%s\\n" "$3" >> "$DEPLOYED"`,
    functions: [first, failed, later].map((slug) => ({
      slug,
      verifyJwt: false,
    })),
  })

  assert.equal(result.status, 1)
  assert.equal(readFileSync(deployed, 'utf8'), `${first}\n`)
  const report = readFileSync(summary, 'utf8')
  assert.match(report, new RegExp(`${first} version 17.*verified`))
  assert.match(report, new RegExp(`${failed}.*verification failed`))
  assert.match(report, new RegExp(`${later}.*skipped`))
})

test('records the deployed Quran reader version before reporting a failed hosted preflight', (t) => {
  const { result, deployed, summary } = runBackend(t)
  assert.equal(readFileSync(deployed, 'utf8'), 'quran-reader\n', result.stderr)
  assert.match(readFileSync(summary, 'utf8'), /quran-reader version 17/)
  assert.match(result.stderr, /Hosted smoke failed: Retired Quran chapters/)
  assert.equal(result.status, 1)
})

test('records the existing Quran reader version when the CLI confirms a bundle match', (t) => {
  const { result, deployed, summary } = runBackend(t, {
    deployScript: 'printf "No change found in Function: quran-reader\\n" >&2',
    existingReaderIsPublic: true,
  })
  assert.equal(readFileSync(deployed, 'utf8'), '', result.stderr)
  assert.match(readFileSync(summary, 'utf8'), /quran-reader version 16/)
  assert.match(result.stderr, /Hosted smoke failed: Retired Quran chapters/)
  assert.equal(result.status, 1)
})

test('deployment failures report a safe category without echoing CLI credentials', (t) => {
  const { result, deployed } = runBackend(t, {
    deployScript:
      'printf "HTTP 403: %s\\n" "$SUPABASE_ACCESS_TOKEN" >&2; exit 1',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /quran-reader.*authorization.*exit 1/)
  assert.doesNotMatch(result.stdout + result.stderr, /fixture-supabase-token/)
  assert.equal(readFileSync(deployed, 'utf8'), '')
})

test('reports the deployed version as failed when the hosted JWT setting differs', (t) => {
  const { result, deployed, summary } = runBackend(t, {
    readerJwtAfterDeploy: true,
  })
  assert.equal(readFileSync(deployed, 'utf8'), 'quran-reader\n')
  const report = readFileSync(summary, 'utf8')
  assert.match(report, /quran-reader version 17.*verification failed/)
  assert.doesNotMatch(report, /Hosted smoke passed/)
  assert.match(result.stderr, /Invalid hosted metadata for quran-reader/)
  assert.equal(result.status, 1)
})

for (const { scenario, selection, selected, browser, status } of [
  {
    scenario: 'fails when selected work is skipped',
    selection: 'success',
    selected: 'true',
    browser: 'skipped',
    status: 1,
  },
  {
    scenario: 'fails when the detector fails after reporting unaffected',
    selection: 'failure',
    selected: 'false',
    browser: 'skipped',
    status: 1,
  },
  {
    scenario: 'passes when the detector confirms an unaffected change',
    selection: 'success',
    selected: 'false',
    browser: 'skipped',
    status: 0,
  },
  {
    scenario: 'passes when selected work succeeds',
    selection: 'success',
    selected: 'true',
    browser: 'success',
    status: 0,
  },
]) {
  test(`the Prototype E2E check ${scenario}`, () => {
    const { jobs } = load(readFileSync('.github/workflows/e2e.yml', 'utf8'))
    const check = Object.values(jobs).find(({ name }) => name === 'playwright')
    assert.ok(check)

    const result = spawnSync(check.steps[0].run, {
      shell: true,
      encoding: 'utf8',
      env: {
        ...process.env,
        SELECTION_RESULT: selection,
        E2E_SELECTED: selected,
        E2E_RESULT: browser,
        DATABASE_SELECTED: 'false',
        DATABASE_RESULT: 'skipped',
      },
    })

    assert.equal(result.status, status, result.stdout)
  })
}

function buildSelectionRepository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'release-selection-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => {
    const result = spawnSync(
      'git',
      ['-c', 'user.name=CI test', '-c', 'user.email=ci@example.test', ...args],
      { cwd, encoding: 'utf8' },
    )

    assert.equal(result.status, 0, result.stderr)

    return result.stdout.trim()
  }

  git('init', '--quiet', '-b', 'main')

  return { cwd, git }
}

function getProductionSelection({
  cwd,
  sha,
  mainSha = sha,
  command = 'select',
  builtPages,
  verifiedFunctions,
  expectedError,
  event,
  verifiedSha,
  failedBackendSha,
}) {
  const output = join(cwd, 'output')
  const summary = join(cwd, 'summary')
  const baseline = JSON.stringify(verifiedSha ?? null)
  const backendAttempt = JSON.stringify(failedBackendSha ?? null)
  writeFileSync(summary, '')

  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `
    import { http, HttpResponse } from "msw";
    import { setupServer } from "msw/node";
    const repository = "https://api.github.com/repos/example/site";
    const baseline = ${baseline};
    const backendAttempt = ${backendAttempt};
    const server = setupServer(
      http.get(repository + "/git/ref/heads/main", () =>
        HttpResponse.json({ object: { sha: "${mainSha}" } })),
      http.get(repository + "/deployments", ({ request }) => {
        const pages = new URL(request.url).searchParams.get("environment") === "github-pages";
        const sha = pages ? baseline : backendAttempt;
        return HttpResponse.json(sha ? [{ id: pages ? 1 : 2, sha }] : []);
      }),
      http.get(repository + "/deployments/:id/statuses", ({ params }) =>
        HttpResponse.json([{ state: params.id === "1" ? "success" : "failure" }])),
      http.get(repository + "/actions/workflows/deploy-pages.yml/runs", () =>
        HttpResponse.json({ workflow_runs: [{ id: 1, head_sha: baseline, conclusion: "success" }] })),
      http.get(repository + "/actions/runs/1/jobs", () =>
        HttpResponse.json({ jobs: [{ name: "verification / playwright", conclusion: "success" }] })),
    );
    server.listen({ onUnhandledFrame: "error" });
    process.argv[2] = "${command}";
    try { await import("./scripts/pages-release/ci.mjs"); }
    finally { server.close(); }
  `,
    ],
    {
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH,
        GIT_DIR: join(cwd, '.git'),
        GIT_WORK_TREE: cwd,
        GITHUB_EVENT_NAME: event,
        BUILT_PAGES: builtPages,
        VERIFIED_FUNCTIONS: JSON.stringify(verifiedFunctions),
        GITHUB_REF: 'refs/heads/main',
        GITHUB_RUN_ATTEMPT: '1',
        GITHUB_RUN_ID: '2',
        GITHUB_SHA: sha,
        GITHUB_REPOSITORY: 'example/site',
        GH_TOKEN: 'fixture-github-token',
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
      },
    },
  )

  if (expectedError) {
    assert.equal(result.status, 1)
    assert.match(result.stderr, expectedError)
    return
  }

  assert.equal(result.status, 0, result.stderr)
  const selection = new Map(
    readFileSync(output, 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split('=')),
  )

  return { selection, summary: readFileSync(summary, 'utf8') }
}

function configureReleaseTarget({ cwd, git }) {
  const slug = 'report-export'
  const entrypoint = 'functions/report-export/serve.mjs'

  mkdirSync(join(cwd, 'supabase', dirname(entrypoint)), { recursive: true })
  writeFileSync(
    join(cwd, 'supabase/config.toml'),
    `[functions."${slug}"]\nentrypoint = "./${entrypoint}"\n`,
  )
  writeFileSync(
    join(cwd, 'supabase', entrypoint),
    'Deno.serve(() => new Response())',
  )
  git('add', '.')
  git('commit', '-m', 'Configure a new release target')

  return { slug, entrypoint }
}

test('the push selects Hifz Revision Planner tests since the verified baseline and requires browser verification', (t) => {
  const { cwd, git } = buildSelectionRepository(t)
  configureReleaseTarget({ cwd, git })
  const verifiedSha = git('rev-parse', 'HEAD')
  const directory = join(cwd, 'apps/prototype/hifz-revision-planner')
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'calendar.test.tsx'), 'Calendar test\n')
  git('add', '.')
  git('commit', '-m', 'Check calendar navigation')
  const sha = git('rev-parse', 'HEAD')

  const { selection, summary } = getProductionSelection({
    cwd,
    sha,
    verifiedSha,
    event: 'push',
  })

  assert.equal(selection.get('browser'), 'true')
  assert.equal(selection.get('verify_prototype'), 'true')
  assert.equal(selection.get('test_collections'), 'hifz-revision-planner')
  assert.match(summary, /Selected collections: hifz-revision-planner\n/)
  assert.match(summary, /Vitest: 1 of 1 files/)
})

test('a superseded push selects verification and skips both releases', (t) => {
  const { cwd, git } = buildSelectionRepository(t)
  configureReleaseTarget({ cwd, git })
  const sha = git('rev-parse', 'HEAD')

  const { selection, summary } = getProductionSelection({
    cwd,
    sha,
    mainSha: 'b'.repeat(40),
    event: 'push',
  })

  assert.equal(selection.get('verify_functions'), 'true')
  assert.equal(selection.get('verify_pages'), 'true')
  assert.equal(selection.get('backend'), 'false')
  assert.equal(selection.get('pages'), 'false')
  assert.match(summary, /superseded/i)
})

test('production eligibility excludes a push superseded during verification', (t) => {
  const { cwd } = buildSelectionRepository(t)

  const { selection, summary } = getProductionSelection({
    cwd,
    sha: 'a'.repeat(40),
    mainSha: 'b'.repeat(40),
    event: 'push',
    command: 'eligible',
  })

  assert.equal(selection.get('eligible'), 'false')
  assert.match(summary, /superseded/i)
})

test('after waiting, skips newly published Pages but retains the failed backend release', (t) => {
  const { cwd, git } = buildSelectionRepository(t)
  const { slug } = configureReleaseTarget({ cwd, git })
  const sha = git('rev-parse', 'HEAD')
  const target = { slug, verifyJwt: true }

  const { selection } = getProductionSelection({
    cwd,
    sha,
    event: 'push',
    command: 'eligible',
    verifiedSha: sha,
    failedBackendSha: sha,
    builtPages: 'true',
    verifiedFunctions: [target],
  })

  assert.equal(selection.get('pages'), 'false')
  assert.equal(selection.get('backend'), 'true')
  assert.deepEqual(JSON.parse(selection.get('backend_functions')), [target])
})

test('under the release lock, rejects Pages publication without a verified artifact', (t) => {
  const { cwd, git } = buildSelectionRepository(t)
  const { slug } = configureReleaseTarget({ cwd, git })

  getProductionSelection({
    cwd,
    sha: git('rev-parse', 'HEAD'),
    event: 'push',
    command: 'eligible',
    builtPages: 'false',
    verifiedFunctions: [{ slug, verifyJwt: true }],
    expectedError: /Pages artifact/,
  })
})

test('under the release lock, rejects unverified backend targets and changed JWT settings', (t) => {
  const { cwd, git } = buildSelectionRepository(t)
  const { slug } = configureReleaseTarget({ cwd, git })
  const sha = git('rev-parse', 'HEAD')

  for (const verifiedFunctions of [
    [],
    [{ slug: 'another-function', verifyJwt: true }],
    [{ slug, verifyJwt: false }],
  ]) {
    getProductionSelection({
      cwd,
      sha,
      event: 'push',
      command: 'eligible',
      builtPages: 'true',
      verifiedFunctions,
      expectedError: /Unverified Edge Function/,
    })
  }
})

test('the production selector emits the configured targets from the checked-out commit', (t) => {
  const { cwd, git } = buildSelectionRepository(t)
  const { slug } = configureReleaseTarget({ cwd, git })
  const sha = git('rev-parse', 'HEAD')

  const { selection, summary } = getProductionSelection({
    cwd,
    sha,
    event: 'workflow_dispatch',
  })

  assert.equal(selection.get('backend'), 'true')
  assert.deepEqual(JSON.parse(selection.get('backend_functions')), [
    { slug, verifyJwt: true },
  ])
  assert.equal(selection.get('verify_pages'), 'true')
  assert.match(summary, new RegExp(`Edge Functions selected.*${slug}`))
})

test('a revert and documentation push after a failed backend release select backend verification without building Pages', (t) => {
  const { cwd, git } = buildSelectionRepository(t)
  const { slug, entrypoint } = configureReleaseTarget({ cwd, git })
  const verifiedSha = git('rev-parse', 'HEAD')
  writeFileSync(
    join(cwd, 'supabase', entrypoint),
    'Deno.serve(() => new Response("Changed response"))',
  )

  git('add', 'supabase')
  git('commit', '-m', 'Change the backend response')
  const failedBackendSha = git('rev-parse', 'HEAD')
  git('revert', '--no-edit', failedBackendSha)
  writeFileSync(join(cwd, 'README.md'), 'Update repository documentation\n')
  git('add', 'README.md')
  git('commit', '-m', 'Update documentation after the backend attempt')
  const sha = git('rev-parse', 'HEAD')

  const { selection } = getProductionSelection({
    cwd,
    sha,
    event: 'push',
    verifiedSha,
    failedBackendSha,
  })

  assert.deepEqual(JSON.parse(selection.get('backend_functions')), [
    { slug, verifyJwt: true },
  ])
  assert.equal(selection.get('quality'), 'true')
  assert.equal(selection.get('verify_functions'), 'true')
  assert.equal(selection.get('pages'), 'false')
  assert.equal(selection.get('verify_pages'), 'false')
})

function writeSelectionFiles(cwd, paths, content) {
  for (const path of paths) {
    const file = join(cwd, path)

    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
}

function getPullRequestReport(t, paths, { baseOverride, existing = [] } = {}) {
  const { cwd, git } = buildSelectionRepository(t)
  const githubOutput = join(cwd, 'output')
  const summary = join(cwd, 'summary')

  writeSelectionFiles(cwd, existing, 'Existing test\n')
  git('add', '.')
  git('commit', '--allow-empty', '-m', 'PR base')
  const base = git('rev-parse', 'HEAD')
  git('switch', '-c', 'feature')
  writeSelectionFiles(cwd, paths, 'Changed in the PR\n')

  git('add', '.')
  git('commit', '-m', 'PR changes')
  git('switch', 'main')
  git('merge', '--no-ff', '-m', 'Tested PR merge', 'feature')
  const sha = git('rev-parse', 'HEAD')

  const result = spawnSync(
    process.execPath,
    ['scripts/prototype-e2e/pr-ci.mjs'],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_DIR: join(cwd, '.git'),
        GIT_WORK_TREE: cwd,
        GITHUB_EVENT_NAME: 'pull_request',
        GITHUB_REF: 'refs/pull/1/merge',
        GITHUB_SHA: sha,
        GITHUB_OUTPUT: githubOutput,
        GITHUB_STEP_SUMMARY: summary,
        PULL_REQUEST_BASE_SHA: baseOverride ?? base,
      },
    },
  )

  assert.equal(result.status, 0, result.stderr)

  return {
    output: readFileSync(githubOutput, 'utf8'),
    report: readFileSync(summary, 'utf8'),
  }
}

function getPullRequestSelection(t, paths, options) {
  return getPullRequestReport(t, paths, options).output
}

test('selects the Explorer collection for an Explorer change', (t) => {
  const output = getPullRequestSelection(t, [
    'apps/prototype/quran-com-content-explorer/explorer.test.tsx',
  ])

  assert.match(output, /^test_collections=quran-com-content-explorer$/m)
})

test('the PR selects Quran Questions & Recall tests and keeps Prototype and Pages required', (t) => {
  const { output, report } = getPullRequestReport(
    t,
    [
      'apps/prototype/quran-questions-recall/study-related.test.tsx',
      'apps/prototype/tests/prototypes/quran/study-mistakes.e2e.ts',
    ],
    {
      existing: [
        'apps/prototype/quran/linked-questions.test.tsx',
        'apps/prototype/tests/prototypes/quran/dictionary-browser.e2e.ts',
      ],
    },
  )

  assert.equal(
    output,
    'prototype=true\nfunctions=false\npages=true\ndatabase=false\ntest_collections=quran-questions-recall\n',
  )
  assert.match(report, /Selected collections: quran-questions-recall/)
  assert.match(report, /Vitest: 1 of 2 files/)
  assert.match(report, /Playwright: 1 of 2 files/)
  assert.match(
    report,
    /Excluded 2 files[\s\S]*linked-questions\.test\.tsx[\s\S]*dictionary-browser\.e2e\.ts/,
  )
})

test('shared features and styles keep all suites even alongside a route change', (t) => {
  for (const path of [
    'apps/prototype/src/features/study/study-passages.ts',
    'apps/prototype/src/features/mushaf/edition-source.ts',
    'apps/prototype/quran-vocabulary-tracker/vocabulary-type.css',
  ]) {
    const { output, report } = getPullRequestReport(
      t,
      ['apps/prototype/quran-questions-recall/study-related.test.tsx', path],
      {
        existing: [
          'apps/prototype/mushaf-reader/search.test.tsx',
          'apps/prototype/tests/prototypes/quran/recitation-calendar.e2e.ts',
        ],
      },
    )

    assert.match(output, /^prototype=true$/m)
    assert.doesNotMatch(output, /test_collections=/)
    assert.match(report, /Full suites/)
    assert.match(report, /Excluded 0 files/)
  }
})

test('the PR selector reports a Next-only pull request as unaffected', (t) => {
  const output = getPullRequestSelection(t, [
    'apps/next-vercel-supabase-app/src/app/page.tsx',
  ])

  assert.equal(
    output,
    'prototype=false\nfunctions=false\npages=false\ndatabase=false\n',
  )
})

test('the PR selector reports a Quran function README-only pull request as unaffected', (t) => {
  const output = getPullRequestSelection(t, [
    'supabase/functions/quran-reader/README.md',
  ])

  assert.equal(
    output,
    'prototype=false\nfunctions=false\npages=false\ndatabase=false\n',
  )
})

test('the PR selector reports a Prototype guide-only pull request as unaffected', (t) => {
  const output = getPullRequestSelection(t, [
    'apps/prototype/AGENTS.md',
    'apps/prototype/hifdh-companion/AGENTS.md',
  ])

  assert.equal(
    output,
    'prototype=false\nfunctions=false\npages=false\ndatabase=false\n',
  )
})

for (const path of [
  'packages/ui/.storybook/prototypes/mushaf.mdx',
  'apps/prototype/public/qul/p1.json',
]) {
  test(`the PR selector selects Pages when a README changes alongside ${path}`, (t) => {
    const output = getPullRequestSelection(t, [
      'supabase/functions/quran-reader/README.md',
      path,
    ])

    assert.match(output, /^pages=true$/m)
  })
}

test('the PR selector selects all four tasks when it cannot read the pull request base', (t) => {
  const output = getPullRequestSelection(
    t,
    ['apps/next-vercel-supabase-app/src/app/page.tsx'],
    { baseOverride: '1'.repeat(40) },
  )

  assert.equal(
    output,
    'prototype=true\nfunctions=true\npages=true\ndatabase=true\n',
  )
})

test('the Pages check distinguishes unaffected, completed and incomplete quality work', () => {
  const { jobs } = readReleaseWorkflow('pages-verification.yml')
  const check = Object.values(jobs).find(
    ({ name }) => name === 'Pages quality and routing',
  )

  for (const [selection, selected, quality, status] of [
    ['success', 'false', 'skipped', 0],
    ['failure', 'false', 'skipped', 1],
    ['success', 'true', 'skipped', 1],
    ['success', 'true', 'success', 0],
    ['success', '', 'skipped', 1],
  ]) {
    const result = spawnSync(check.steps[0].run, {
      shell: true,
      encoding: 'utf8',
      env: {
        ...process.env,
        SELECTION_RESULT: selection,
        DATABASE_SELECTED: 'false',
        DATABASE_RESULT: 'skipped',
        QUALITY_SELECTED: selected,
        QUALITY_RESULT: quality,
        SUITES_SELECTED: 'true',
        SUITES_RESULT: 'success',
      },
    })

    assert.equal(result.status, status, `${selection}:${selected}:${quality}`)
    assert.equal(
      result.stdout.includes('Pages quality unaffected.'),
      selected === 'false' && status === 0,
    )
  }
})

test('the PR selector selects only database verification for pgTAP changes', (t) => {
  const output = getPullRequestSelection(t, [
    'supabase/tests/database/account-deletion/account_deletion.test.sql',
  ])

  assert.equal(
    output,
    'prototype=false\nfunctions=false\npages=false\ndatabase=true\n',
  )
})

test('required checks reject failed or missing selected database verification', () => {
  const workflows = [
    ['pages-verification.yml', ['quality', 'prototype-required']],
    ['pr-verification.yml', ['pages-required', 'prototype-required']],
    ['e2e.yml', ['required']],
  ]
  for (const [file, checks] of workflows) {
    const { jobs } = load(readFileSync(`.github/workflows/${file}`, 'utf8'))
    for (const check of checks) {
      for (const [selected, result, status] of [
        ['true', 'success', 0],
        ['true', 'failure', 1],
        ['true', 'skipped', 1],
        ['false', 'skipped', 0],
      ]) {
        const run = spawnSync(jobs[check].steps[0].run, {
          shell: true,
          encoding: 'utf8',
          env: {
            ...process.env,
            SELECTION_RESULT: 'success',
            DATABASE_SELECTED: selected,
            DATABASE_RESULT: result,
            QUALITY_SELECTED: 'false',
            QUALITY_RESULT: 'skipped',
            E2E_SELECTED: 'false',
            E2E_RESULT: 'skipped',
            PROTOTYPE_SELECTED: 'false',
            PAGES_SELECTED: 'false',
            FUNCTIONS_SELECTED: 'false',
            BROWSER_SELECTED: 'false',
            SUITES_RESULT: 'skipped',
            BROWSER_RESULT: 'skipped',
            PAGES_RESULT: 'skipped',
          },
        })

        assert.equal(
          run.status,
          status,
          `${file}/${check}: ${selected}:${result}`,
        )
      }
    }
  }
})

test('Pages publication rejects failed database verification before calling the release gate', () => {
  const { jobs } = readReleaseWorkflow('pages-production.yml')
  const command = jobs.gate.steps.find(({ run }) => run).run
  for (const [quality, status] of [
    ['success', 0],
    ['failure', 1],
  ]) {
    const run = spawnSync('bash', ['-ec', command], {
      env: {
        ...process.env,
        QUALITY_RESULT: quality,
        SUITES_RESULT: 'success',
        SELECTION_RESULT: 'success',
        BUILD_RESULT: 'success',
        BACKEND_REQUIRED: 'false',
        BACKEND_RESULT: 'skipped',
      },
      encoding: 'utf8',
    })

    assert.equal(run.status, status, run.stderr)
  }
})

test('function changes select the database job for real API verification', (t) => {
  const output = getPullRequestSelection(t, [
    'supabase/functions/account-deletion/index.ts',
  ])

  assert.match(output, /^database=true$/m)
})
