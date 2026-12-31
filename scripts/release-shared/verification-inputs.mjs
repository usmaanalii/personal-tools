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
const frontend = ['prototype', 'pages']
const apps = ['next', ...frontend]
const generators = [...frontend, 'functions']
const applicationTasks = [...apps, 'functions']

const rootInputs = new Map([
  ...[
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    '.nvmrc',
    '.npmrc',
  ].map((path) => [path, [...applicationTasks, 'biome']]),
  ['biome.json', ['biome', 'next']],
  ['pyproject.toml', ['ruff']],
  ['requirements-lint.txt', ['ruff']],
  ['.gitignore', ['biome', 'ruff']],
  ['.vercelignore', ['next']],
  ['skills-lock.json', ['biome']],
  ['.github/dependabot.yml', []],
  ['.github/workflows/lint.yml', ['biome', 'ruff']],
  ['.github/workflows/preview-access.yml', ['qa_workflows']],
  ['.github/workflows/qa-backend.yml', ['qa_workflows']],
  ['.github/workflows/deploy-pages.yml', [...generators, 'database']],
  ['.github/workflows/pages-verification.yml', [...generators, 'database']],
  ['.github/workflows/pages-production.yml', [...generators, 'database']],
  ['.github/workflows/pages-artifact.yml', ['pages']],
  ['.github/workflows/pages-hosted.yml', ['pages']],
  ['.github/workflows/e2e.yml', [...generators, 'database']],
  ['.github/workflows/pr-verification.yml', [...generators, 'database']],
  ['.github/workflows/next-app.yml', ['next']],
  ['.github/workflows/vercel-app.yml', ['next']],
  ['.github/workflows/account-deletion-production.yml', ['functions']],
  ['apps/prototype/tests/infrastructure/accessibility.ts', ['pages']],
  ['.github/workflows/quran-mushaf-sync.yml', ['functions']],
  ['.github/actions/setup-prototype-chromium/action.yml', frontend],
  ['.github/actions/setup-release-node/action.yml', applicationTasks],
  ['.github/workflows/database-tests.yml', ['database']],
  ['.github/workflows/prototype-collections.yml', ['prototype']],
  ['.github/workflows/integration-tests.yml', ['prototype', 'functions']],
  ['docs/database/schema.md', ['database']],
  ['docs/database/relationships.png', ['database']],
  ['supabase/config.toml', ['functions', 'database']],
  ['supabase/seed.sql', ['database']],
  ['supabase/ownership.yaml', ['database']],
  ['supabase/functions/package.json', generators],
  ['supabase/functions/prototype-vocabulary-identities/batch.ts', generators],
  ['supabase/functions/_shared/vocabulary-index.ts', generators],
  ['supabase/functions/_shared/read-deadline.ts', generators],
])

const prefixes = [
  ['apps/next-vercel-supabase-app/', ['next']],
  // Storybook includes Prototype stories and serves its QUL assets.
  ['apps/prototype/tests/pages/', ['pages']],
  ['apps/prototype/tests/catalogue/', ['pages']],
  ['apps/prototype/tests/', ['prototype']],
  ['apps/prototype/', frontend],
  ['packages/api-contracts/', [...apps, 'functions']],
  ['packages/auth/', apps],
  ['packages/design-tokens/', apps],
  ['packages/ui/.storybook/', ['pages']],
  ['packages/ui/', apps],
  ['supabase/functions/quran-reader/', generators],
  ['supabase/functions/_shared/quran-foundation/', generators],
  ['supabase/functions/', ['functions']],
  ['scripts/database-docs/', ['database']],
  ['scripts/ownership/', ['database']],
  ['supabase/migrations/', ['functions', 'database']],
  ['supabase/schemas/', ['database']],
  ['supabase/seeds/', ['database']],
  ['supabase/templates/', ['functions']],
  ['supabase/tests/', ['database']],
  ['scripts/prototype-e2e/', generators],
  ['scripts/preview-access/', []],
  ['scripts/pages-preview/', frontend],
  ['scripts/pages-release/', ['pages', 'functions']],
  ['scripts/releases/', ['next']],
  ['scripts/release-shared/', all],
  ['.githooks/', ['biome', 'ruff']],
]

const documentation = new Set([
  'README.md',
  'AGENTS.md',
  'GLOSSARY.md',
  '.github/workflows/README.md',
  '.github/workflows/VERCEL_RELEASES.md',
  'apps/next-vercel-supabase-app/README.md',
  'apps/next-vercel-supabase-app/AGENTS.md',
  'apps/prototype/README.md',
  'apps/prototype/AGENTS.md',
  'apps/prototype/hifdh-companion/AGENTS.md',
  'apps/prototype/mushaf-reader/AGENTS.md',
  'apps/prototype/quran-questions-recall/AGENTS.md',
  'apps/prototype/quran-vocabulary-tracker/AGENTS.md',
  'apps/prototype/quran/AGENTS.md',
  'supabase/functions/quran-reader/assets/data/lane/README.md',
  'supabase/functions/quran-reader/assets/data/mufradat/README.md',
  'supabase/functions/quran-reader/assets/data/quran/README.md',
  'packages/api-contracts/README.md',
  'packages/ui/README.md',
  'supabase/functions/README.md',
  'supabase/functions/quran-reader/README.md',
])

export function isColocatedFunctionTest(path) {
  return /^supabase\/functions\/[^/]+\/tests\//.test(path)
}

export function isVerificationDocumentation(path) {
  return documentation.has(path) || /^docs\/.*\.md$/.test(path)
}

export function isApiDocsInput(path) {
  return (
    path.startsWith('scripts/api-docs/') ||
    path === 'supabase/config.toml' ||
    (/^supabase\/functions\/(?:quran-reader|mushaf-reader|account-deletion|prototype-quran-vocabulary-tracker|_shared)\//.test(
      path,
    ) &&
      isFunctionRuntimeInput(path))
  )
}

export function isFunctionRuntimeInput(path) {
  return (
    !isVerificationDocumentation(path) &&
    !isColocatedFunctionTest(path) &&
    !path.startsWith('supabase/functions/tests/') &&
    !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path) &&
    !/\.(?:md|mdx)$/i.test(path) &&
    path !== 'supabase/functions/vitest.config.ts'
  )
}

export function verificationPlan(paths) {
  if (paths === null) return { tasks: new Set(all) }
  const tasks = new Set()
  for (const path of paths) {
    if (!rootInputs.has(path) && isVerificationDocumentation(path)) continue

    const storyOwners = /^packages\/ui\/src\/.*\.stories\.tsx?$/.test(path)
      ? frontend
      : undefined
    const owners = isColocatedFunctionTest(path)
      ? ['functions']
      : (rootInputs.get(path) ??
        storyOwners ??
        prefixes.find(([prefix]) => path.startsWith(prefix))?.[1])
    const apiDocs = isApiDocsInput(path)
    if (!owners && !apiDocs) {
      return {
        tasks: new Set(all),
        reason:
          'At least one changed path has no recorded owner; verifying conservatively.',
      }
    }
    for (const task of owners ?? []) tasks.add(task)
    if (apiDocs) tasks.add('pages')
    if (/^scripts\/api-docs\/[^/]+\.mts$/.test(path)) tasks.add('functions')
    if (/\.(?:[cm]?[jt]sx?|jsonc?|css|graphql|gql|html)$/.test(path))
      tasks.add('biome')
    if (path.endsWith('.py')) tasks.add('ruff')
  }
  return { tasks }
}
