import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const commitSha = /^[a-f0-9]{40}$/

export function changedPaths({ base, revision, pullRequest = false, cwd }) {
  function git(args, expectedStatuses = []) {
    const result = spawnSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    if (result.error) throw result.error
    if (result.status === 0) return result.stdout
    if (expectedStatuses.includes(result.status)) return null
    throw new Error(
      `Git comparison failed at ${args[0]} (exit ${result.status})`,
    )
  }

  if (
    !commitSha.test(revision) ||
    git(['rev-parse', 'HEAD']).trim() !== revision
  ) {
    throw new Error('The checkout does not match the workflow revision')
  }
  if (!commitSha.test(base)) return null

  if (pullRequest) {
    // GitHub tests the synthetic merge commit, whose first parent is the PR base.
    const [, firstParent, secondParent] = git([
      'rev-list',
      '--parents',
      '-n',
      '1',
      revision,
    ])
      .trim()
      .split(' ')
    if (firstParent !== base || !secondParent) return null
  } else {
    if (
      git(['rev-parse', '--verify', '--quiet', `${base}^{commit}`], [1]) ===
      null
    )
      return null
    if (git(['merge-base', '--is-ancestor', base, revision], [1]) === null)
      return null
  }

  return git(['diff', '--no-renames', '--name-only', '-z', base, revision])
    .split('\0')
    .filter(Boolean)
}

export function reportComparison({
  task,
  base,
  revision,
  paths,
  selected,
  summary,
  reason,
}) {
  const baseline = commitSha.test(base) ? base : 'no baseline'
  const outcome = selected ? 'selected' : 'unaffected'
  const explanation =
    reason ??
    (paths === null
      ? 'Comparison unavailable; verifying conservatively.'
      : `${paths.length} changed path(s). ${selected ? 'At least one task input changed.' : 'No task inputs changed.'}`)
  const message = `${task}: ${outcome}. Baseline ${baseline}; tested revision ${revision}. ${explanation}`
  console.log(message)
  if (summary) appendFileSync(summary, `${message}\n`)
}
