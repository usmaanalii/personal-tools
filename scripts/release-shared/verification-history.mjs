export async function verifiedBase(github, runId, workflow, requiredJob) {
  try {
    const { workflow_runs: runs } = await github(
      `actions/workflows/${workflow}/runs?branch=main&event=push&status=success`,
    )
    if (!Array.isArray(runs)) return null
    const run = runs.find(
      (run) => run?.conclusion === 'success' && String(run.id) !== runId,
    )
    if (!run || !requiredJob) return run?.head_sha
    const { jobs } = await github(`actions/runs/${run.id}/jobs?filter=latest`)
    return jobs?.some(
      (job) => job.name === requiredJob && job.conclusion === 'success',
    )
      ? run.head_sha
      : null
  } catch {
    return null
  }
}
