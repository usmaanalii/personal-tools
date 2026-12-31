import type { SpawnSyncReturns } from 'node:child_process'
import { z } from 'zod'

const findings = z.array(
  z.looseObject({
    file: z.url(),
    antipattern: z.string(),
    severity: z.string(),
  }),
)

export function parseDesignFindings(
  result: Pick<SpawnSyncReturns<string>, 'status' | 'stdout' | 'stderr'>,
) {
  if (result.status !== 0 && result.status !== 2)
    throw new Error(
      result.stderr.trim() || `Impeccable exited with ${result.status}`,
    )

  return findings.parse(JSON.parse(result.stdout))
}
