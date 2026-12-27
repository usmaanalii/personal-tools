import { z } from 'zod'
import { resolveQuranOrigins } from '../_shared/quran-foundation/origins.ts'
import { createMushafReadHandler } from './read.ts'

const databaseUrl = z.url().parse(Deno.env.get('SUPABASE_URL'))
const keys = z.object({
  quran_mushaf_sync: z.string().startsWith('sb_secret_'),
})
const { quran_mushaf_sync: serviceKey } = keys.parse(
  JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'),
)

Deno.serve(
  createMushafReadHandler({
    databaseUrl,
    serviceKey,
    origins: resolveQuranOrigins(Deno.env.get('MUSHAF_READ_ALLOWED_ORIGINS')),
  }),
)
