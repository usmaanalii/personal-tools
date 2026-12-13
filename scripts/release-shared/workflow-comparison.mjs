import { changedPaths } from './comparison.mjs'
import { verifiedBase } from './verification-history.mjs'

export async function workflowComparison(
  env,
  github,
  workflow,
  pullRequestBase,
) {
  const pullRequest = env.GITHUB_EVENT_NAME === 'pull_request'
  const push = env.GITHUB_EVENT_NAME === 'push'
  const base = push
    ? await verifiedBase(github, env.GITHUB_RUN_ID, workflow)
    : pullRequestBase
  const paths =
    push || pullRequest
      ? changedPaths({ base, revision: env.GITHUB_SHA, pullRequest })
      : null
  return { base, paths }
}
