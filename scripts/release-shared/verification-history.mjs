export async function verifiedBase(github, runId, workflow) {
  try {
    const { workflow_runs: runs } = await github(
      `actions/workflows/${workflow}/runs?branch=main&event=push&status=success`,
    )
    if (!Array.isArray(runs)) return null
    return runs.find(
      (run) => run?.conclusion === 'success' && String(run.id) !== runId,
    )?.head_sha
  } catch {
    return null
  }
}
