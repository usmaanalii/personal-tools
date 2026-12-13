import { verifiedBase } from '../release-shared/verification-history.mjs'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'

export async function selectPrototypeE2e(
  { event, pullRequestBase, runId },
  { changedSince, github, report },
) {
  const base =
    event === 'push'
      ? await verifiedBase(github, runId, 'e2e.yml')
      : pullRequestBase
  const paths = /^[a-f0-9]{40}$/.test(base) ? await changedSince(base) : null
  const { tasks, reason } = verificationPlan(paths)
  const selected = tasks.has('prototype') || tasks.has('functions')
  report?.({ base, paths, selected, tasks, reason })
  return selected
}
