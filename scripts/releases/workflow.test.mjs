import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load } from 'js-yaml'

const caller = load(readFileSync('.github/workflows/next-app.yml', 'utf8'))
const app = load(readFileSync('.github/workflows/vercel-app.yml', 'utf8'))

for (const [scenario, selection, selected, application, expected] of [
  ['passes when selected app work succeeds', 'success', 'true', 'success', 0],
  ['passes an unaffected skip', 'success', 'false', 'skipped', 0],
  ['fails when selected app work is skipped', 'success', 'true', 'skipped', 1],
  ['fails when detection fails', 'failure', 'false', 'skipped', 1],
  ['fails when selected app work fails', 'success', 'true', 'failure', 1],
  ['fails when app work is cancelled', 'success', 'true', 'cancelled', 1],
]) {
  test(`the Next.js summary ${scenario}`, () => {
    const required = caller.jobs.required
    const [step] = required.steps

    const result = spawnSync('bash', ['-e', '-c', step.run], {
      env: {
        SELECTION_RESULT: selection,
        APP_SELECTED: selected,
        APP_RESULT: application,
      },
    })

    assert.equal(result.status, expected)
  })
}

test('gates Vercel writes and explicit credential forwarding through the production job', () => {
  const { release, quality } = app.jobs
  const writer = release.steps.find(({ run }) =>
    run?.includes('scripts/releases/run.mjs'),
  )
  assert.ok(writer)
  const releaseSecrets = {
    VERCEL_TOKEN: `\${{ secrets.VERCEL_TOKEN }}`,
    VERCEL_AUTOMATION_BYPASS_SECRET: `\${{ secrets.VERCEL_AUTOMATION_BYPASS_SECRET }}`,
  }

  assert.equal(release.needs, 'quality')
  assert.equal(
    release.if,
    "github.ref == 'refs/heads/main' && (github.event_name == 'push' || github.event_name == 'workflow_dispatch')",
  )
  assert.deepEqual(release.environment, { name: `\${{ inputs.environment }}` })
  assert.equal(release.concurrency['cancel-in-progress'], false)
  assert.equal(quality.environment, undefined)
  assert.doesNotMatch(JSON.stringify(quality), /secrets\./)
  assert.deepEqual(caller.jobs.app.secrets, releaseSecrets)
  assert.deepEqual(writer.env, {
    PROJECT: `\${{ inputs.project }}`,
    GH_TOKEN: `\${{ github.token }}`,
    ...releaseSecrets,
  })
})
