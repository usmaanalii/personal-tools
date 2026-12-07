import { z } from 'zod'
import { publishPageOne } from './publish.ts'

const refreshEnvironment = z.object({
  projectRef: z.string().regex(/^[a-z0-9]{20}$/),
  serviceKey: z.string().startsWith('sb_secret_'),
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
})

export async function runPageOneRefresh(
  readEnv: (name: string) => string | undefined,
) {
  const { projectRef, serviceKey, clientId, clientSecret } =
    refreshEnvironment.parse({
      projectRef: readEnv('SUPABASE_PROJECT_REF'),
      serviceKey: readEnv('MUSHAF_SUPABASE_SECRET_KEY'),
      clientId: readEnv('QF_PRODUCTION_CLIENT_ID'),
      clientSecret: readEnv('QF_PRODUCTION_CLIENT_SECRET'),
    })

  await publishPageOne(
    { clientId, clientSecret },
    { url: `https://${projectRef}.supabase.co`, serviceKey },
  )
}

if (import.meta.main) {
  try {
    await runPageOneRefresh((name) => Deno.env.get(name))
    console.log('Quran.com Mushaf page 1 sync completed')
  } catch {
    console.error('Quran.com Mushaf page 1 sync failed')
    Deno.exitCode = 1
  }
}
