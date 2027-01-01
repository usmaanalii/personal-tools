import { execFileSync, spawnSync } from 'node:child_process'
import { verificationPlan } from '../release-shared/verification-inputs.mjs'

const [, , base, revision] = process.argv

// A push can publish a ref other than HEAD, including from a detached checkout.
function getPushPaths() {
  if (/^0+$/.test(base)) return null

  const diff = execFileSync(
    'git',
    ['diff', '--no-renames', '--name-only', '-z', base, revision, '--'],
    { encoding: 'utf8' },
  )

  return diff.split('\0').filter(Boolean)
}

if (verificationPlan(getPushPaths()).tasks.has('prototype')) {
  const scan = spawnSync(
    'bash',
    ['scripts/prototype-e2e/scan-linux.sh', revision],
    {
      stdio: 'inherit',
    },
  )

  if (scan.error) throw scan.error

  process.exitCode = scan.status ?? 1
}
