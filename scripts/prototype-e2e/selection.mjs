const documentationOnlyFiles = [
  'apps/prototype/AGENTS.md',
  'supabase/functions/quran-reader/README.md',
]

const prototypeE2eDirectories = [
  'apps/prototype/',
  'packages/api-contracts/',
  'packages/auth/',
  'packages/design-tokens/',
  'packages/ui/',
  'scripts/prototype-e2e/',
  'scripts/release-shared/',
  'supabase/functions/',
]

const prototypeE2eFiles = [
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.nvmrc',
  '.github/workflows/e2e.yml',
]

export async function selectPrototypeE2e(
  { event, pullRequestBase, runId },
  { changedSince, github, report },
) {
  const base =
    event === 'push' ? await verifiedBase(github, runId) : pullRequestBase
  const paths = /^[a-f0-9]{40}$/.test(base) ? await changedSince(base) : null
  const selected =
    paths === null ||
    paths
      .filter((path) => !documentationOnlyFiles.includes(path))
      .some(
        (path) =>
          prototypeE2eFiles.includes(path) ||
          prototypeE2eDirectories.some((prefix) => path.startsWith(prefix)),
      )
  report?.({ base, paths, selected })
  return selected
}

async function verifiedBase(github, runId) {
  try {
    const { workflow_runs: runs } = await github(
      'actions/workflows/e2e.yml/runs?branch=main&event=push&status=success',
    )
    if (!Array.isArray(runs)) return null
    return runs.find(
      (run) => run?.conclusion === 'success' && String(run.id) !== runId,
    )?.head_sha
  } catch {
    return null
  }
}
