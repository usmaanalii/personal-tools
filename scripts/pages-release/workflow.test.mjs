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

function releaseWorkflow() {
  return load(readFileSync('.github/workflows/deploy-pages.yml', 'utf8'))
}

test('only provides approved policy contact details to the main-branch Pages build', () => {
  const { jobs } = releaseWorkflow()
  const policySteps = Object.values(jobs).flatMap(({ steps }) =>
    steps.filter(({ env }) => env?.PROTOTYPE_POLICY_CONTACT),
  )

  assert.deepEqual(
    policySteps.map(({ run }) => run),
    ['pnpm build:pages'],
  )
  assert.equal(
    policySteps[0].env.PROTOTYPE_POLICY_CONTACT,
    `\${{ github.ref == 'refs/heads/main' && (secrets.PROTOTYPE_POLICY_CONTACT || secrets.PLAYGROUND_POLICY_CONTACT) || '' }}`,
  )
})

test('builds and verifies the hosted Mushaf only when main has a hosted URL', () => {
  const { jobs } = releaseWorkflow()
  const build = jobs.build.steps.find(({ run }) => run === 'pnpm build:pages')
  const local = jobs.build.steps.find(({ run }) => run === 'pnpm test:pages')
  const hosted = jobs.verify.steps.find(({ run }) =>
    run?.endsWith(' pnpm test:pages'),
  )
  const enabled = `\${{ github.ref == 'refs/heads/main' && vars.QURAN_COM_MUSHAF_HOSTED_URL != '' && 'true' || 'false' }}`

  assert.equal(
    build.env.VITE_QURAN_COM_MUSHAF_HOSTED_URL,
    `\${{ github.ref == 'refs/heads/main' && vars.QURAN_COM_MUSHAF_HOSTED_URL || '' }}`,
  )
  assert.equal(build.env.VITE_QURAN_COM_MUSHAF_PREVIEW, enabled)
  assert.equal(local.env.VITE_QURAN_COM_MUSHAF_PREVIEW, enabled)
  assert.equal(hosted.env.VITE_QURAN_COM_MUSHAF_PREVIEW, enabled)
})

test('the Pages writer depends on the backend gate and new pushes leave production runs in progress', () => {
  const { jobs, concurrency } = releaseWorkflow()
  assert.equal(jobs.deploy.needs, 'gate')
  assert.deepEqual(jobs.gate.needs, ['selection', 'build', 'backend'])
  assert.deepEqual(jobs.backend.needs, ['selection', 'build'])
  assert.equal(concurrency['cancel-in-progress'], false)
})

test('requires a fresh main run and backend selection for the production backend job', () => {
  const { jobs } = releaseWorkflow()
  // This production expression is a wiring contract. GitHub evaluates it on the runner.
  assert.equal(
    jobs.backend.if.replace(/\s+/g, ' ').trim(),
    "github.ref == 'refs/heads/main' && github.run_attempt == 1 && needs.selection.outputs.backend == 'true'",
  )
  assert.notEqual(jobs.backend['continue-on-error'], true)
  const deployAndSmoke = jobs.backend.steps.find(
    (step) => step.run === 'node scripts/pages-release/ci.mjs backend',
  )
  assert.ok(deployAndSmoke)
  assert.notEqual(deployAndSmoke['continue-on-error'], true)
})

test('Pages can publish after its gate passes with the optional backend job skipped', () => {
  const { jobs } = releaseWorkflow()
  // The explicit status function prevents GitHub's implicit success() from propagating the skip.
  assert.equal(
    jobs.deploy.if,
    `\${{ !cancelled() && needs.gate.result == 'success' }}`,
  )
})

test('passes the published URL to Pages verification and rejects missing publication', () => {
  const { jobs } = releaseWorkflow()
  const verify = jobs.verify
  assert.ok(
    verify,
    'Expected an independent verification job after publishing Pages',
  )
  assert.deepEqual(verify.needs, ['selection', 'deploy'])
  assert.equal(
    verify.if.replace(/\s+/g, ' ').trim(),
    "!cancelled() && needs.selection.result == 'success' && needs.selection.outputs.pages == 'true'",
  )
  const requirePublication = verify.steps[0]
  assert.equal(
    requirePublication.env.DEPLOY_RESULT,
    `\${{ needs.deploy.result }}`,
  )
  for (const [deployResult, expectedStatus] of [
    ['skipped', 1],
    ['failure', 1],
    ['success', 0],
  ]) {
    const result = spawnSync(requirePublication.run, {
      shell: true,
      env: { ...process.env, DEPLOY_RESULT: deployResult },
      encoding: 'utf8',
    })
    assert.equal(result.status, expectedStatus, deployResult)
  }
  const browser = verify.steps.find(({ run }) =>
    run?.endsWith(' pnpm test:pages'),
  )
  assert.ok(browser)
  assert.equal(
    browser.env.PLAYWRIGHT_BASE_URL,
    `\${{ needs.deploy.outputs.page_url }}`,
  )
  assert.equal(
    jobs.deploy.outputs.page_url,
    `\${{ steps.deployment.outputs.page_url }}`,
  )
})

test('the production command cannot succeed without Supabase credentials', () => {
  const result = spawnSync(
    process.execPath,
    ['scripts/pages-release/ci.mjs', 'backend'],
    {
      env: {
        ...process.env,
        SUPABASE_ACCESS_TOKEN: '',
        SUPABASE_PROJECT_REF: '',
        VITE_SUPABASE_URL: '',
      },
      encoding: 'utf8',
    },
  )
  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /Invalid Supabase deployment credentials or target/,
  )
})

function runBackend(
  t,
  {
    deployScript = 'printf "%s\\n" "$3" >> "$DEPLOYED"',
    quranJwtAfterDeploy = false,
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
        return HttpResponse.json({
          slug, status: updated || slug === "hello" ? "ACTIVE" : "THROTTLED",
          verify_jwt: slug === "quran" && (!updated || ${quranJwtAfterDeploy}), version: updated ? 17 : 16,
        });
      }),
      http.get("https://${project}.supabase.co/functions/v1/hello", () =>
        HttpResponse.json({}, { status: 503 })),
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
        SUPABASE_PROJECT_REF: project,
        VITE_SUPABASE_URL: `https://${project}.supabase.co`,
        SUPABASE_ACCESS_TOKEN: 'fixture-supabase-token',
      },
      encoding: 'utf8',
    },
  )
  return { result, deployed, summary }
}

test('records both new versions before reporting a failed hosted greeting', (t) => {
  const { result, deployed, summary } = runBackend(t)
  assert.equal(readFileSync(deployed, 'utf8'), 'hello\nquran\n', result.stderr)
  assert.match(
    readFileSync(summary, 'utf8'),
    /hello version 17\n- quran version 17/,
  )
  assert.match(result.stderr, /Hosted smoke failed: Hello greeting/)
  assert.equal(result.status, 1)
})

test('records the existing hello version when the CLI confirms a bundle match', (t) => {
  const { result, deployed, summary } = runBackend(t, {
    deployScript:
      'if [ "$3" = hello ]; then printf "No change found in Function: hello\\n" >&2; else printf "%s\\n" "$3" >> "$DEPLOYED"; fi',
  })
  assert.equal(readFileSync(deployed, 'utf8'), 'quran\n', result.stderr)
  assert.match(
    readFileSync(summary, 'utf8'),
    /hello version 16\n- quran version 17/,
  )
  assert.match(result.stderr, /Hosted smoke failed: Hello greeting/)
  assert.equal(result.status, 1)
})

test('deployment failures report a safe category without echoing CLI credentials', (t) => {
  const { result, deployed } = runBackend(t, {
    deployScript:
      'printf "HTTP 403: %s\\n" "$SUPABASE_ACCESS_TOKEN" >&2; exit 1',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /hello.*authorization.*exit 1/)
  assert.doesNotMatch(result.stdout + result.stderr, /fixture-supabase-token/)
  assert.equal(readFileSync(deployed, 'utf8'), '')
})

test('recovery fails when the new Quran version still requires JWT verification', (t) => {
  const { result, deployed, summary } = runBackend(t, {
    quranJwtAfterDeploy: true,
  })
  assert.equal(readFileSync(deployed, 'utf8'), 'hello\nquran\n')
  assert.match(readFileSync(summary, 'utf8'), /hello version 17/)
  assert.doesNotMatch(
    readFileSync(summary, 'utf8'),
    /quran version|Hosted smoke passed/,
  )
  assert.match(result.stderr, /Invalid hosted metadata for quran/)
  assert.equal(result.status, 1)
})

function runPagesGate(backendResult) {
  const { jobs } = releaseWorkflow()
  const step = jobs.gate.steps.find(({ run }) => run?.endsWith('ci.mjs gate'))
  const needs = {
    selection: {
      result: 'success',
      outputs: { backend: 'true', pages: 'true' },
    },
    build: { result: 'success' },
    backend: { result: backendResult },
  }
  const env = Object.fromEntries(
    Object.entries(step.env).map(([key, expression]) => {
      const match = /^[$]\{\{\s*needs\.([\w.]+)\s*\}\}$/.exec(expression)
      const value = match
        ? match[1]
            .split('.')
            .reduce((context, segment) => context?.[segment], needs)
        : expression
      assert.equal(typeof value, 'string', `Unresolved gate input ${key}`)
      return [key, value]
    }),
  )
  return spawnSync(step.run, {
    shell: true,
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
  })
}

test('the workflow blocks Pages when backend smoke failed', () => {
  const blocked = runPagesGate('failure')
  assert.match(blocked.stderr, /Pages publication is blocked/)
  assert.equal(blocked.status, 1)
  assert.equal(runPagesGate('success').status, 0)
})

test('the Prototype E2E workflow selector reports a Quran README-only pull request as unaffected', (t) => {
  const { jobs, on } = load(readFileSync('.github/workflows/e2e.yml', 'utf8'))
  const selection = jobs.changes.steps.find(({ id }) => id === 'filter')

  const output = getPullRequestSelection(t, selection.run, [
    'supabase/functions/quran/README.md',
  ])

  assert.ok(Object.hasOwn(on, 'pull_request'))
  assert.equal(output, 'e2e=false\n')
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
      },
    })

    assert.equal(result.status, status, result.stdout)
  })
}

function getPullRequestSelection(t, command, paths, { baseOverride } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'pr-selection-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const githubOutput = join(cwd, 'output')
  const git = (...args) => {
    const result = spawnSync(
      'git',
      ['-c', 'user.name=CI test', '-c', 'user.email=ci@example.test', ...args],
      { cwd, encoding: 'utf8' },
    )

    assert.equal(result.status, 0, result.stderr)

    return result.stdout.trim()
  }

  git('init', '--quiet')
  git('commit', '--allow-empty', '-m', 'PR base')
  const base = git('rev-parse', 'HEAD')
  for (const path of paths) {
    const file = join(cwd, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, 'Changed in the PR\n')
  }

  git('add', '.')
  git('commit', '-m', 'PR changes')
  const sha = git('rev-parse', 'HEAD')

  const result = spawnSync(command, {
    shell: true,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_DIR: join(cwd, '.git'),
      GIT_WORK_TREE: cwd,
      GITHUB_EVENT_NAME: 'pull_request',
      GITHUB_REF: 'refs/pull/1/merge',
      GITHUB_SHA: sha,
      GITHUB_OUTPUT: githubOutput,
      PULL_REQUEST_BASE_SHA: baseOverride ?? base,
    },
  })

  assert.equal(result.status, 0, result.stderr)

  return readFileSync(githubOutput, 'utf8')
}

function getPagesPrSelection(t, paths, options) {
  const selection = releaseWorkflow().jobs.selection.steps.find(
    ({ id }) => id === 'select',
  )

  return getPullRequestSelection(t, selection.run, paths, options)
}

test('the Pages selector reports a Next-only pull request as unaffected', (t) => {
  const output = getPagesPrSelection(t, [
    'apps/next-vercel-supabase-app/src/app/page.tsx',
  ])

  assert.equal(output, 'quality=false\n')
})

test('the Pages selector reports a Quran function README-only pull request as unaffected', (t) => {
  const output = getPagesPrSelection(t, ['supabase/functions/quran/README.md'])

  assert.equal(output, 'quality=false\n')
})

test('the Pages selector reports a Prototype guide-only pull request as unaffected', (t) => {
  const output = getPagesPrSelection(t, ['apps/prototype/AGENTS.md'])

  assert.equal(output, 'quality=false\n')
})

for (const path of [
  'packages/ui/.storybook/prototypes/mushaf.mdx',
  'apps/prototype/public/qul/p1.json',
]) {
  test(`the Pages selector selects quality when a README changes alongside ${path}`, (t) => {
    const output = getPagesPrSelection(t, [
      'supabase/functions/quran/README.md',
      path,
    ])

    assert.equal(output, 'quality=true\n')
  })
}

test('the Pages selector selects quality when it cannot read the pull request base', (t) => {
  const output = getPagesPrSelection(
    t,
    ['apps/next-vercel-supabase-app/src/app/page.tsx'],
    { baseOverride: '1'.repeat(40) },
  )

  assert.equal(output, 'quality=true\n')
})

test('the Pages check distinguishes unaffected, completed and incomplete quality work', () => {
  const { jobs } = releaseWorkflow()
  const check = Object.values(jobs).find(
    ({ name }) => name === 'Pages quality and routing',
  )

  assert.deepEqual(check.needs, ['selection', 'build'])
  assert.equal(
    jobs.selection.if,
    "github.event_name == 'pull_request' || github.ref == 'refs/heads/main'",
  )
  assert.equal(
    jobs.selection.outputs.quality,
    `\${{ steps.select.outputs.quality }}`,
  )
  assert.equal(
    jobs.build.if.replace(/\s+/g, ' ').trim(),
    "needs.selection.outputs.quality == 'true'",
  )
  assert.deepEqual(check.steps[0].env, {
    SELECTION_RESULT: `\${{ needs.selection.result }}`,
    QUALITY_SELECTED: `\${{ needs.selection.outputs.quality }}`,
    QUALITY_RESULT: `\${{ needs.build.result }}`,
  })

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
        QUALITY_SELECTED: selected,
        QUALITY_RESULT: quality,
      },
    })

    assert.equal(result.status, status, `${selection}:${selected}:${quality}`)
    assert.equal(
      result.stdout.includes('Pages quality unaffected.'),
      selected === 'false' && status === 0,
    )
  }
})
