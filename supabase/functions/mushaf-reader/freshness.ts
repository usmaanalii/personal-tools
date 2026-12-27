import { z } from 'zod'

const editionState = z.object({
  last_synced_at: z.iso.datetime({ offset: true }),
  unpublished: z.array(z.unknown()),
})
const msPerHour = 60 * 60 * 1_000
const alertAgeHours = 5 * 24

export async function readMushafSyncAgeHours(
  database: { readonly url: string; readonly serviceKey: string },
  now = Date.now(),
) {
  const url = new URL('/rest/v1/quran_mushaf_edition', database.url)
  url.searchParams.set('select', 'last_synced_at,unpublished')

  const response = await fetch(url, {
    headers: {
      apikey: database.serviceKey,
      Accept: 'application/vnd.pgrst.object+json',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error('Could not read the Mushaf edition age')

  const state = editionState.parse(await response.json())
  if (state.unpublished.length) throw new Error('Mushaf edition is withdrawn')

  const ageHours = Math.floor(
    (now - Date.parse(state.last_synced_at)) / msPerHour,
  )
  if (ageHours >= alertAgeHours)
    throw new Error(`Mushaf edition is ${ageHours} hours old`)

  return ageHours
}

if (import.meta.main) {
  const project = z
    .string()
    .regex(/^[a-z0-9]{20}$/)
    .parse(Deno.env.get('SUPABASE_PROJECT_REF'))
  const serviceKey = z
    .string()
    .startsWith('sb_secret_')
    .parse(Deno.env.get('MUSHAF_SUPABASE_SECRET_KEY'))
  const age = await readMushafSyncAgeHours({
    url: `https://${project}.supabase.co`,
    serviceKey,
  })

  console.log(`Mushaf edition last synced ${age} hours ago`)
}
