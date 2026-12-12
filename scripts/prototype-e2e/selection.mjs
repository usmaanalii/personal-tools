const documentationOnlyFiles = [
  'apps/prototype/AGENTS.md',
  'supabase/functions/quran/README.md',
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
  { changedSince, github },
) {
  const paths = await getChangedPaths(
    { event, pullRequestBase, runId },
    { changedSince, github },
  )

  if (paths === null) {
    console.warn(
      'No comparable Prototype E2E baseline. Running full verification.',
    )
    return true
  }

  return paths
    .filter((path) => !documentationOnlyFiles.includes(path))
    .some(
      (path) =>
        prototypeE2eFiles.includes(path) ||
        prototypeE2eDirectories.some((prefix) => path.startsWith(prefix)),
    )
}

async function getChangedPaths(
  { event, pullRequestBase, runId },
  { changedSince, github },
) {
  try {
    const base =
      event === 'push' ? await verifiedBase(github, runId) : pullRequestBase

    if (base && /^[a-f0-9]{40}$/.test(base)) {
      return await changedSince(base)
    }
  } catch {
    return null
  }

  return null
}

async function verifiedBase(github, runId) {
  const { workflow_runs: runs } = await github(
    'actions/workflows/e2e.yml/runs?branch=main&event=push&status=success',
  )

  return runs.find(
    (run) => run.conclusion === 'success' && String(run.id) !== runId,
  )?.head_sha
}
