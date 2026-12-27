import { z } from 'zod'
import { publishMushafEdition, publishPageOne } from './publish.ts'

const refreshEnvironment = z.object({
  projectRef: z.string().regex(/^[a-z0-9]{20}$/),
  serviceKey: z.string().startsWith('sb_secret_'),
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  edition: z.enum(['page-one', 'full']).default('page-one'),
  rebuild: z.enum(['true', 'false']).default('false'),
})

export async function runMushafRefresh(
  readEnv: (name: string) => string | undefined,
) {
  const { projectRef, serviceKey, clientId, clientSecret, edition, rebuild } =
    refreshEnvironment.parse({
      projectRef: readEnv('SUPABASE_PROJECT_REF'),
      serviceKey: readEnv('MUSHAF_SUPABASE_SECRET_KEY'),
      clientId: readEnv('QF_PRODUCTION_CLIENT_ID'),
      clientSecret: readEnv('QF_PRODUCTION_CLIENT_SECRET'),
      edition: readEnv('MUSHAF_SYNC_EDITION'),
      rebuild: readEnv('MUSHAF_REBUILD_EDITION'),
    })
  const credentials = { clientId, clientSecret }
  const database = { url: `https://${projectRef}.supabase.co`, serviceKey }

  if (edition === 'full') {
    await publishMushafEdition(credentials, database, rebuild === 'true')
    return
  }

  if (rebuild === 'true')
    throw new Error('Edition rebuild requires full Mushaf sync')

  await publishPageOne(credentials, database)
}

if (import.meta.main) {
  try {
    await runMushafRefresh((name) => Deno.env.get(name))
    console.log('Quran.com Mushaf sync completed')
  } catch {
    console.error('Quran.com Mushaf sync failed')
    Deno.exitCode = 1
  }
}
