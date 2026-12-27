import assert from 'node:assert/strict'
import { test } from 'node:test'
import { selectRelease } from '../../../../scripts/pages-release/policy.mjs'
import { verificationPlan } from '../../../../scripts/release-shared/verification-inputs.mjs'

for (const input of [
  'apps/prototype/quran-vocabulary-tracker/design-history/word-targets/record.json',
  'packages/ui/src/dialog/design-history/dialog-placement/evidence/baseline.png',
  'packages/ui/.storybook/design-history/records.mjs',
  'packages/ui/.storybook/main.ts',
]) {
  test(`selects Pages without a backend release for ${input}`, async () => {
    const sha = 'a'.repeat(40)
    const io = {
      latest: async () => ({ sha, state: 'success' }),
      changedSince: async () => [input],
      filesAt: () => ['supabase/functions/quran-reader/index.ts'],
      readAt: () => '[functions.quran-reader]\nverify_jwt = false\n',
    }

    const release = await selectRelease({ revision: sha }, io)
    const { tasks } = verificationPlan([input])

    assert.deepEqual(release, { functions: [], pages: true })
    assert.ok(tasks.has('pages'))
    assert.ok(!tasks.has('database'))
    assert.ok(!tasks.has('functions'))
  })
}
