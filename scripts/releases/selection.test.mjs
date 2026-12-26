import assert from 'node:assert/strict'
import test from 'node:test'
import { project } from './config.mjs'
import { selectProjectWork } from './selection.mjs'

// These two pretend apps share a UI package. They let us check which apps need
// work without adding an unused app or provisioning another Vercel project.
// The tests cover file selection; they do not call GitHub's deployment-history API.
const projects = [
  { key: 'first', affected: ['apps/first/', 'packages/ui/'] },
  { key: 'second', affected: ['apps/second/', 'packages/ui/'] },
]

function getReleaseProjects(changed) {
  return projects.filter(
    (app) =>
      selectProjectWork(app, { verification: changed, production: changed })
        .release,
  )
}

test('selects Next checks and release for a pending shared auth change', () => {
  const work = selectProjectWork(project('next'), {
    verification: [],
    production: ['packages/auth/src/index.ts'],
  })

  assert.deepEqual(work, { quality: true, release: true })
})

;[
  {
    name: 'selects only the app whose source changed',
    changed: ['apps/first/page.tsx'],
    expected: [projects[0]],
  },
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
    assert.deepEqual(getReleaseProjects(changed), expected)
  })
})

test('selects no apps for a workflow guide edit', () => {
  assert.deepEqual(getReleaseProjects(['.github/workflows/README.md']), [])
})

test('selects quality checks but not release for a Next input pending verification', () => {
  const work = selectProjectWork(project('next'), {
    verification: ['apps/next-vercel-supabase-app/src/app/page.tsx'],
    production: [],
  })

  assert.deepEqual(work, { quality: true, release: false })
})

test('skips Next checks and release for a Storybook-only push', () => {
  const changed = ['packages/ui/.storybook/design-history/catalogue.mjs']

  const work = selectProjectWork(project('next'), {
    verification: changed,
    production: changed,
  })

  assert.deepEqual(work, { quality: false, release: false })
})
