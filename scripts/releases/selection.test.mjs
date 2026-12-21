import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { selectProjects, selectProjectWork } from './selection.mjs'

// These two pretend apps share a UI package. They let us check which apps need
// work without adding an unused app or provisioning another Vercel project.
// The tests cover file selection; they do not call GitHub's deployment-history API.
const projects = [
  { key: 'next', affected: ['apps/next/', 'packages/ui/'] },
  { key: 'second', affected: ['apps/second/', 'packages/ui/'] },
]

test('selects only the app whose source changed', () => {
  // Editing one app should not rebuild the other one.
  assert.deepEqual(selectProjects(projects, ['apps/next/page.tsx']), [
    projects[0],
  ])
})

test('selects the Next app when the shared auth contract changes', () => {
  const configuredProjects = JSON.parse(
    readFileSync(new URL('./projects.json', import.meta.url), 'utf8'),
  )
  const selectedProjects = selectProjects(configuredProjects, [
    'packages/auth/src/index.ts',
  ])
  assert.ok(selectedProjects.some(({ key }) => key === 'next'))
})

;[
  {
    name: 'selects both apps when their shared package changes',
    changed: ['packages/ui/button.tsx'],
    expected: projects,
  },
  {
    name: 'selects no apps for unrelated documentation',
    changed: ['docs/guide.md'],
    expected: [],
  },
  {
    name: 'selects every app when the lockfile changes',
    changed: ['pnpm-lock.yaml'],
    expected: projects,
  },
  {
    name: 'selects every app when shared release tooling changes',
    changed: ['scripts/release-shared/github.mjs'],
    expected: projects,
  },
  {
    name: 'selects every app when change detection is unavailable',
    changed: null,
    expected: projects,
  },
  { name: 'selects no apps when no files changed', changed: [], expected: [] },
].forEach(({ name, changed, expected }) => {
  test(name, () => {
    assert.deepEqual(selectProjects(projects, changed), expected)
  })
})

test('selects no apps for a workflow guide edit', () => {
  assert.deepEqual(
    selectProjects(projects, ['.github/workflows/README.md']),
    [],
  )
})

test('selects quality checks but not release for a Next input pending verification', () => {
  const [project] = JSON.parse(
    readFileSync(new URL('./projects.json', import.meta.url), 'utf8'),
  )
  const work = selectProjectWork(project, {
    verification: ['apps/next-vercel-supabase-app/src/app/page.tsx'],
    production: [],
  })

  assert.deepEqual(work, { quality: true, release: false })
})

test('skips Next checks and release for a Storybook-only push', () => {
  const [project] = JSON.parse(
    readFileSync(new URL('./projects.json', import.meta.url), 'utf8'),
  )
  const changed = ['packages/ui/.storybook/design-history/catalogue.mjs']

  const work = selectProjectWork(project, {
    verification: changed,
    production: changed,
  })

  assert.deepEqual(work, { quality: false, release: false })
})
