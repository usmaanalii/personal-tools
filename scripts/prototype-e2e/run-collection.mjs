import { execFileSync } from 'node:child_process'
import {
  getSelectedTests,
  getPrototypeTests,
} from '../release-shared/prototype-tests.mjs'

const root = 'apps/prototype/'

export function getCollectionRun(inputs, expected) {
  const plan = getPrototypeTests(inputs.map((file) => root + file))
  const selected = plan.reason ?? plan.collections.join(',')

  if (selected !== expected) {
    throw new Error(`Expected ${expected}, selected ${selected}`)
  }

  return getFilters(plan)
}

export function getProjectFilters(project, scope) {
  if (project === 'infrastructure') return []

  const plan = getSelectedTests(scope)

  if (!plan) return []

  const { vitest, playwright } = getFilters(plan)

  if (project === 'ui')
    return vitest.filter((file) => !file.startsWith('tests/infrastructure/'))

  return playwright
}

function getFilters(plan) {
  return {
    vitest: plan.vitest.map((file) => file.slice(root.length)),
    playwright: plan.browser.map(
      (file) => `${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
    ),
  }
}

function getRunArguments(suite, expected, inputs) {
  if (expected === '--project') {
    const [project] = inputs
    const filters = getProjectFilters(project, process.env.TEST_COLLECTIONS)

    return [...filters, '--project', project]
  }

  const filters = getCollectionRun(inputs, expected)[suite]

  if (!filters.length) throw new Error(`No ${suite} files selected`)

  console.log(
    `Verified ${expected} for ${inputs.join(', ')}. Running ${filters.length} ${suite} files.`,
  )

  return filters
}

if (import.meta.main) {
  const [suite, expected, ...inputs] = process.argv.slice(2)

  if (suite !== 'vitest' && suite !== 'playwright')
    throw new Error('Unknown suite')

  const args = getRunArguments(suite, expected, inputs)
  const script = suite === 'vitest' ? 'test' : 'test:e2e'

  execFileSync('pnpm', ['--filter', 'prototype', 'run', script, ...args], {
    stdio: 'inherit',
  })
}
