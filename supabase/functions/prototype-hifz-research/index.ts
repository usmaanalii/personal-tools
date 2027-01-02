import { createWorker } from './worker.ts'

function required(name: string) {
  const value = Deno.env.get(name)

  if (!value) throw new Error('Missing research configuration')

  return value
}

Deno.serve(
  createWorker({
    url: required('SUPABASE_URL'),
    owner: required('HIFZ_RESEARCH_OWNER'),
    digest: required('HIFZ_RESEARCH_DIGEST'),
    key: required('SUPABASE_SERVICE_ROLE_KEY'),
    delivery: {
      origin: Deno.env.get('HIFZ_EVENT_ORIGIN'),
      from: Deno.env.get('HIFZ_EVENT_FROM'),
      to: Deno.env.get('HIFZ_EVENT_TO'),
      sender: Deno.env.get('HIFZ_EVENT_SENDER'),
      anon: Deno.env.get('SUPABASE_ANON_KEY'),
    },
  }),
)
