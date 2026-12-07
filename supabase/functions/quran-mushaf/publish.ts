import { z } from 'zod'
import { refreshPageOne, retainedPageSchema } from './refresh.ts'

const storeRow = z.object({
  revision: z.number().int().nonnegative(),
  retained: retainedPageSchema.nullable(),
})

type Database = {
  readonly url: string
  readonly serviceKey: string
}

export async function publishPageOne(
  credentials: Parameters<typeof refreshPageOne>[0],
  database: Database,
) {
  const url = new URL('/rest/v1/quran_mushaf_page_one', database.url)
  const headers = {
    apikey: database.serviceKey,
    Accept: 'application/vnd.pgrst.object+json',
  }
  const current = await fetch(url, { headers, redirect: 'error' })

  if (!current.ok) throw new Error('Could not read the Mushaf sync state')

  const { revision, retained } = storeRow.parse(await current.json())
  const next = await refreshPageOne(credentials, retained)

  url.searchParams.set('revision', `eq.${revision}`)
  url.searchParams.set('select', 'revision')

  const saved = await fetch(url, {
    method: 'PATCH',
    redirect: 'error',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({ revision: revision + 1, retained: next }),
  })

  if (!saved.ok) throw new Error('Could not publish the Mushaf sync state')
}
