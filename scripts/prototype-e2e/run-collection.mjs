import { execFileSync } from 'node:child_process'
import { getPrototypeTests } from '../release-shared/prototype-tests.mjs'

const root = 'apps/prototype/'

export function getCollectionRun(inputs, expected) {
  const plan = getPrototypeTests(inputs.map((file) => root + file))
  const selected = plan.reason ?? plan.collections.join(',')

  if (selected !== expected) {
    throw new Error(`Expected ${expected}, selected ${selected}`)
  }

  return {
    vitest: plan.vitest.map((file) => file.slice(root.length)),
    browser: plan.browser.map(
      (file) => `${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
    ),
  }
}

if (import.meta.main) {
  const [suite, expected, ...inputs] = process.argv.slice(2)
  const { vitest, browser } = getCollectionRun(inputs, expected)

  if (suite !== 'vitest' && suite !== 'playwright')
    throw new Error('Unknown suite')

  const filters = suite === 'vitest' ? vitest : browser
  const script = suite === 'vitest' ? 'test' : 'test:e2e'

  if (!filters.length) throw new Error(`No ${suite} files selected`)

  console.log(
    `Verified ${expected} for ${inputs.join(', ')}. Running ${filters.length} ${suite} files.`,
  )
  execFileSync('pnpm', ['--filter', 'prototype', 'run', script, ...filters], {
    stdio: 'inherit',
  })
}
