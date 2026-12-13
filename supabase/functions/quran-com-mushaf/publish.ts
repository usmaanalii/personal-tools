import { z } from 'zod'
import { buildMushafEdition } from './page.ts'
import fontHashes from './qcf-v2-font-sha256.json' with { type: 'json' }
import {
  editionSyncStateSchema,
  readMushafRefresh,
  refreshPageOne,
  retainedPageSchema,
} from './refresh.ts'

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

export async function publishMushafEdition(
  credentials: Parameters<typeof readMushafRefresh>[0],
  database: Database,
  rebuild = false,
) {
  const stateUrl = new URL('/rest/v1/quran_mushaf_edition', database.url)
  stateUrl.searchParams.set('select', 'revision,checkpoint,unpublished')
  const current = await fetch(stateUrl, {
    headers: {
      apikey: database.serviceKey,
      Accept: 'application/vnd.pgrst.object+json',
    },
    redirect: 'error',
  })

  if (!current.ok)
    throw new Error('Could not read the Mushaf edition sync state')

  const { revision, checkpoint, unpublished } = editionSyncStateSchema.parse(
    await current.json(),
  )
  const refresh = await readMushafRefresh(
    credentials,
    rebuild || checkpoint === null ? null : { checkpoint, unpublished },
  )
  const pages =
    refresh.kind === 'replace'
      ? buildMushafEdition(refresh.layout, refresh.hafs, refresh.core).map(
          (page) => {
            const fontSha256 = fontHashes[page.number - 1]

            if (!fontSha256)
              throw new Error('Missing verified Quran Foundation font')

            return { ...page, fontSha256 }
          },
        )
      : null
  const url = new URL('/rest/v1/rpc/quran_mushaf_publish_edition', database.url)
  const saved = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    headers: {
      apikey: database.serviceKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expected_revision: revision,
      next_checkpoint: refresh.checkpoint,
      next_pages: pages,
      next_unpublished: refresh.kind === 'replace' ? [] : refresh.unpublished,
    }),
  })

  if (!saved.ok)
    throw new Error('Could not publish the Mushaf edition sync state')
}
