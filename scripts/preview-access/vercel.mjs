import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

export const team = 'team_MZ10t1hz7YShThLCkaopqpe6'
export const vocabularyFlag = 'VITE_QURAN_VOCABULARY_LEARNING'
const settings = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  vocabularyFlag,
]

async function vercel(args) {
  const result = await promisify(execFile)(
    'vercel',
    [...args, '--scope', team, '--non-interactive'],
    { timeout: 30000 },
  ).catch(() => {
    throw new Error('Check Vercel CLI authentication')
  })

  return result.stdout + (args[0] === 'env' ? result.stderr : '')
}

export async function checkVercel(run = vercel, now = Date.now()) {
  const [history, environment] = await Promise.all([
    run([
      'api',
      `/v6/deployments?teamId=${team}&limit=100&since=${now - 86400000}`,
    ]),
    run(['env', 'ls', 'preview', '--project', 'personal-tools-preview']),
  ])
  const names = environment
    .split('\n')
    .map((line) => line.trim().split(/\s+/)[0])

  return {
    ...getVercelUsage(JSON.parse(history).deployments),
    missing: settings.filter((name) => !names.includes(name)),
  }
}

export function getVercelUsage(deployments) {
  return {
    total: deployments.length,
    cancelled: deployments.filter(({ state }) => state === 'CANCELED').length,
    warning: deployments.length >= 80,
  }
}

if (import.meta.main) {
  const { total, cancelled, warning, missing } = await checkVercel()

  console.log(
    `Team deployments in 24 hours including cancellations — ${total} listed, ${cancelled} cancelled`,
  )

  if (warning)
    console.warn(
      'Check the Vercel Hobby deployment limit before pushing more builds.',
    )
  if (missing.length)
    console.warn(`Preview settings missing — ${missing.join(', ')}`)
}
