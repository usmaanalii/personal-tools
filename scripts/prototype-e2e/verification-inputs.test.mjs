import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import test from 'node:test'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'

test('Pages and catalogue browser specs select their own workflow and Biome', () => {
  for (const suite of ['pages', 'catalogue']) {
    const { tasks } = verificationPlan([
      `apps/prototype/tests/${suite}/routing.e2e.ts`,
    ])

    assert.deepEqual(tasks, new Set(['pages', 'biome']))
  }
})

test('the shared Pages accessibility fixture selects Pages and Biome', () => {
  const { tasks } = verificationPlan([
    'apps/prototype/tests/infrastructure/accessibility.ts',
  ])

  assert.deepEqual(tasks, new Set(['pages', 'biome']))
})

test('shared preview server changes select Prototype, Pages and Biome', () => {
  const { tasks } = verificationPlan([
    'scripts/pages-preview/static-server.mjs',
  ])

  assert.deepEqual(tasks, new Set(['prototype', 'pages', 'biome']))
})

const all = [
  'next',
  'prototype',
  'functions',
  'pages',
  'database',
  'biome',
  'ruff',
  'qa_workflows',
]
test('Pages orchestration selects Prototype, functions, Pages and database checks', () => {
  for (const path of [
    '.github/workflows/deploy-pages.yml',
    '.github/workflows/pages-verification.yml',
    '.github/workflows/pages-production.yml',
  ]) {
    const { tasks } = verificationPlan([path])

    assert.deepEqual(
      tasks,
      new Set(['prototype', 'functions', 'pages', 'database']),
      path,
    )
  }
})

for (const [scenario, paths, expected] of [
  [
    'Next source',
    ['apps/next-vercel-supabase-app/src/app/page.tsx'],
    ['next', 'biome'],
  ],
  [
    'shared auth',
    ['packages/auth/src/index.ts'],
    ['next', 'prototype', 'pages', 'biome'],
  ],
  [
    'shared API contract',
    ['packages/api-contracts/src/index.ts'],
    ['next', 'prototype', 'pages', 'functions', 'biome'],
  ],
  [
    'colocated Quran reader tests',
    ['supabase/functions/quran-reader/tests/dictionary.test.ts'],
    ['functions', 'biome'],
  ],
  [
    'read deadlines used by the local Reader server',
    ['supabase/functions/_shared/read-deadline.ts'],
    ['prototype', 'pages', 'functions', 'biome'],
  ],
  [
    'shared vocabulary index consumed by Prototype and Edge Functions',
    ['supabase/functions/_shared/vocabulary-index.ts'],
    ['prototype', 'pages', 'functions', 'biome'],
  ],
  [
    'local dictionary server',
    ['supabase/functions/quran-reader/index.ts'],
    ['prototype', 'pages', 'functions', 'biome'],
  ],
  [
    'Prototype vocabulary tooling',
    ['apps/prototype/scripts/vocabulary/generate.ts'],
    ['prototype', 'pages', 'biome'],
  ],
  [
    'Python dictionary generator',
    [
      'supabase/functions/quran-reader/assets/scripts/quran-data/import-lane.py',
    ],
    ['prototype', 'pages', 'functions', 'ruff'],
  ],
  [
    'a shared UI Storybook story',
    ['packages/ui/src/button.stories.tsx'],
    ['prototype', 'pages', 'biome'],
  ],
  [
    'shipped Storybook MDX and a Next edit',
    [
      'packages/ui/.storybook/prototypes/mushaf.mdx',
      'apps/next-vercel-supabase-app/src/app/page.tsx',
    ],
    ['pages', 'next', 'biome'],
  ],
  [
    'Prototype QUL assets used by Storybook',
    ['apps/prototype/public/qul/p1.json'],
    ['prototype', 'pages', 'biome'],
  ],
  ['database tests', ['supabase/tests/database/schema.test.sql'], ['database']],
  [
    'database migrations',
    ['supabase/migrations/20261201000000_schema.sql'],
    ['functions', 'database'],
  ],
  [
    'Supabase configuration',
    ['supabase/config.toml'],
    ['functions', 'database', 'pages'],
  ],
  ['declarative schemas', ['supabase/schemas/public.sql'], ['database']],
  ['seed data', ['supabase/seed.sql'], ['database']],
  ['generated database reference', ['docs/database/schema.md'], ['database']],
  [
    'foreign key diagram image',
    ['docs/database/relationships.png'],
    ['database'],
  ],
  ['catalogue query', ['scripts/database-docs/catalog.sql'], ['database']],
  [
    'database reference generator',
    ['scripts/database-docs/generate.py'],
    ['database', 'ruff'],
  ],
  ['database workflow', ['.github/workflows/database-tests.yml'], ['database']],
  [
    'manual collection verification',
    ['.github/workflows/prototype-collections.yml'],
    ['prototype'],
  ],
  [
    'shared integration workflow',
    ['.github/workflows/integration-tests.yml'],
    ['prototype', 'functions'],
  ],
  [
    'backend ownership',
    ['supabase/ownership.yaml', 'scripts/ownership/catalog.sql'],
    ['database'],
  ],
  [
    'Prototype and Pages Chromium setup',
    ['.github/actions/setup-prototype-chromium/action.yml'],
    ['prototype', 'pages'],
  ],
  [
    'artifact build workflow',
    ['.github/workflows/pages-artifact.yml'],
    ['pages'],
  ],
  ['hosted Pages workflow', ['.github/workflows/pages-hosted.yml'], ['pages']],
  [
    'the API reference lockfile',
    ['scripts/api-docs/pnpm-lock.yaml'],
    ['pages'],
  ],
  [
    'OpenAPI catalogue source',
    ['scripts/api-docs/quran-reader.mts'],
    ['pages', 'functions', 'biome'],
  ],
  ['Next workflow', ['.github/workflows/next-app.yml'], ['next']],
  ['QA preview scripts', ['scripts/preview-access/qa.mjs'], ['biome']],
  [
    'QA access workflow',
    ['.github/workflows/preview-access.yml'],
    ['qa_workflows'],
  ],
  [
    'QA migration workflow',
    ['.github/workflows/qa-backend.yml'],
    ['qa_workflows'],
  ],
  ['Ruff configuration', ['pyproject.toml'], ['ruff']],
  [
    'workspace lockfile',
    ['pnpm-lock.yaml'],
    ['next', 'prototype', 'pages', 'functions', 'biome'],
  ],
  [
    'documentation',
    [
      'AGENTS.md',
      'supabase/functions/quran-reader/README.md',
      'docs/style-guide/README.md',
      'docs/database/README.md',
    ],
    [],
  ],
  ['unowned files', ['new-folder/tool.sh'], all],
  ['unavailable comparison', null, all],
]) {
  test(`selects ${expected.join(', ') || 'no checks'} for ${scenario}`, () => {
    assert.deepEqual(verificationPlan(paths).tasks, new Set(expected))
  })
}

test('changes to exported workspace dependencies select their application consumers', () => {
  const readWorkspaceManifest = (directory) =>
    JSON.parse(
      readFileSync(
        new URL(`../../${directory}/package.json`, import.meta.url),
        'utf8',
      ),
    )
  const packageDirectories = readdirSync(
    new URL('../../packages/', import.meta.url),
  ).map((entry) => `packages/${entry}`)
  const workspaceDependencies = new Map(
    [...packageDirectories, 'supabase/functions'].map((directory) => {
      const { name, exports } = readWorkspaceManifest(directory)
      const targets =
        typeof exports === 'string' ? [exports] : Object.values(exports)

      return [name, targets.map((target) => posix.join(directory, target))]
    }),
  )
  const consumers = [
    ['apps/next-vercel-supabase-app', ['next']],
    ['apps/prototype', ['prototype', 'pages']],
    ['supabase/functions', ['functions']],
  ]
  for (const [directory, required] of consumers) {
    const manifest = readWorkspaceManifest(directory)
    const dependencies = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
    }
    const externalWorkspacePackages = Object.entries(dependencies).filter(
      ([, version]) => version.startsWith('workspace:'),
    )
    for (const [name] of externalWorkspacePackages) {
      const changedPaths = workspaceDependencies.get(name)
      assert.ok(
        changedPaths?.length,
        `Unmapped workspace dependency ${name} of ${directory}`,
      )

      for (const path of changedPaths) {
        const { tasks } = verificationPlan([path])
        for (const task of required) {
          assert.ok(tasks.has(task), `${path} changes must select ${task}`)
        }
      }
    }
  }
})
