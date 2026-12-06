import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load } from 'js-yaml'

const caller = load(readFileSync('.github/workflows/next-app.yml', 'utf8'))
const app = load(readFileSync('.github/workflows/vercel-app.yml', 'utf8'))

for (const [selection, application, expected] of [
  ['success', 'success', 0],
  ['success', 'skipped', 0],
  ['failure', 'skipped', 1],
  ['success', 'failure', 1],
  ['success', 'cancelled', 1],
]) {
  test(`reports exit ${expected} for Vercel selection ${selection} and app ${application}`, () => {
    const required = caller.jobs.required
    const [step] = required.steps
    assert.equal(required.name, 'Next.js quality and E2E')
    assert.equal(required.if, 'always()')
    assert.deepEqual(required.needs, ['changes', 'app'])
    assert.deepEqual(step.env, {
      SELECTION_RESULT: `\${{ needs.changes.result }}`,
      APP_RESULT: `\${{ needs.app.result }}`,
    })

    const result = spawnSync('bash', ['-e', '-c', step.run], {
      env: { SELECTION_RESULT: selection, APP_RESULT: application },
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
