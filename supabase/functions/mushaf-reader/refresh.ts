import { z } from 'zod'
import { readProviderToken } from '../_shared/quran-foundation/token.ts'
import { pageOneSchema } from '../../../packages/api-contracts/src/quran-com-mushaf.ts'
import { buildPageOne } from './page.ts'

const contentBase = 'https://apis.quran.foundation/content/api/v4'
const resources = ['mushafs/1', 'mushafs/5', 'quran_core/1'] as const
const syncUrl = `${contentBase}/resources/sync`
const mutationSchema = z.object({
  type: z.enum([
    'RESOURCE_CREATE',
    'RESOURCE_DELETE',
    'RESOURCE_INVALIDATE',
    'RESOURCE_UPDATE',
    'ROW_CREATE',
    'ROW_UPDATE',
    'ROW_DELETE',
  ]),
  resource_group: z.string(),
  resource_id: z.number().int().positive(),
})
const mutationsSchema = z.array(mutationSchema)
const feedSchema = z.object({
  sync: z.discriminatedUnion('has_more', [
    z.object({
      has_more: z.literal(false),
      next_sync_token: z.string().min(1),
      mutations: mutationsSchema,
    }),
    z.object({
      has_more: z.literal(true),
      next_page_url: z.string().min(1),
      mutations: mutationsSchema,
    }),
  ]),
})

type Credentials = { readonly clientId: string; readonly clientSecret: string }
const checkpointSchema = z.string().min(1)
const unpublishedSchema = z.array(z.enum(resources))

export const retainedPageSchema = z.union([
  z.object({ checkpoint: checkpointSchema, page: pageOneSchema }),
  z.object({
    checkpoint: checkpointSchema,
    page: z.null(),
    unpublished: unpublishedSchema.nonempty(),
  }),
])

type RetainedPage = z.infer<typeof retainedPageSchema>

export const editionSyncStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  checkpoint: checkpointSchema.nullable(),
  unpublished: unpublishedSchema,
})

type PreviousSync = {
  readonly checkpoint: string
  readonly unpublished: readonly (typeof resources)[number][]
}

class ContentSyncResponseError extends Error {
  constructor(readonly status: number) {
    super(`Quran Foundation Content Sync returned ${status}`)
  }
}

async function getJson(url: string, headers: HeadersInit): Promise<unknown> {
  const response = await fetch(url, { headers, redirect: 'error' })

  if (!response.ok) throw new ContentSyncResponseError(response.status)

  return response.json()
}

async function readFeed(params: URLSearchParams, headers: HeadersInit) {
  const pages = new Set<string>()
  const mutations: z.infer<typeof mutationSchema>[] = []
  let url = `${syncUrl}?${params}`

  while (!pages.has(url)) {
    pages.add(url)
    const { sync } = feedSchema.parse(await getJson(url, headers))
    mutations.push(...sync.mutations)

    if (!sync.has_more) return { checkpoint: sync.next_sync_token, mutations }

    const next = new URL(sync.next_page_url, contentBase)
    const expected = new URL(syncUrl)

    if (
      next.origin !== expected.origin ||
      next.username ||
      next.password ||
      ![expected.pathname, '/api/v4/resources/sync'].includes(next.pathname) ||
      !next.searchParams.get('cursor')
    ) {
      throw new Error('Unexpected Quran Foundation Content Sync cursor URL')
    }

    url = `${syncUrl}${next.search}`
  }

  throw new Error('Quran Foundation Content Sync returned a repeated cursor')
}

async function readChanges(
  headers: HeadersInit,
  previous: PreviousSync | null,
) {
  const params = new URLSearchParams({
    resources: 'mushafs:1,5;quran_core:1',
    per_page: '100',
  })

  if (previous) {
    params.set('sync_token', previous.checkpoint)

    try {
      return { ...(await readFeed(params, headers)), bootstrap: false }
    } catch (error) {
      if (!(error instanceof ContentSyncResponseError) || error.status !== 410)
        throw error
    }

    params.delete('sync_token')
  }

  params.set('bootstrap', 'true')

  return { ...(await readFeed(params, headers)), bootstrap: true }
}

export async function readMushafRefresh(
  { clientId, clientSecret }: Credentials,
  previous: PreviousSync | null,
) {
  const authResponse = await fetch(
    'https://oauth2.quran.foundation/oauth2/token',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        scope: 'content.quran.read content.sync.read',
      }),
    },
  )
  const token = await readProviderToken(authResponse)
  const headers = { 'x-client-id': clientId, 'x-auth-token': token.value }
  const { checkpoint, mutations, bootstrap } = await readChanges(
    headers,
    previous,
  )

  if (
    previous &&
    !bootstrap &&
    mutations.every((mutation) => mutation.type === 'RESOURCE_UPDATE')
  ) {
    return {
      kind: 'unchanged' as const,
      checkpoint,
      unpublished: previous.unpublished,
    }
  }

  const advertisedResources = new Set(
    mutations.map(
      (mutation) => `${mutation.resource_group}/${mutation.resource_id}`,
    ),
  )

  if (
    bootstrap &&
    !resources.every((resource) => advertisedResources.has(resource))
  ) {
    throw new Error('Quran Foundation Content Sync bootstrap is incomplete')
  }

  const availability = new Map<string, boolean>(
    previous?.unpublished.map((resource) => [resource, false]),
  )

  for (const mutation of mutations) {
    const resource = `${mutation.resource_group}/${mutation.resource_id}`

    if (mutation.type === 'RESOURCE_DELETE') availability.set(resource, false)
    if (mutation.type === 'RESOURCE_CREATE') availability.set(resource, true)
  }

  const unpublished = resources.filter(
    (resource) => availability.get(resource) === false,
  )

  if (unpublished.length > 0) {
    return { kind: 'withdrawn' as const, checkpoint, unpublished }
  }

  const [layout, hafs, core] = await Promise.all(
    resources.map((resource) =>
      getJson(`${contentBase}/resources/snapshots/${resource}`, headers),
    ),
  )

  return { kind: 'replace' as const, checkpoint, layout, hafs, core }
}

export async function refreshPageOne(
  credentials: Credentials,
  previous: RetainedPage | null,
): Promise<RetainedPage> {
  const refresh = await readMushafRefresh(
    credentials,
    previous && {
      checkpoint: previous.checkpoint,
      unpublished: previous.page === null ? previous.unpublished : [],
    },
  )

  if (refresh.kind === 'unchanged' && previous)
    return { ...previous, checkpoint: refresh.checkpoint }
  if (refresh.kind === 'withdrawn')
    return {
      checkpoint: refresh.checkpoint,
      page: null,
      unpublished: refresh.unpublished,
    }
  if (refresh.kind !== 'replace')
    throw new Error('Mushaf sync has no previous publication')

  return {
    checkpoint: refresh.checkpoint,
    page: buildPageOne(refresh.layout, refresh.hafs, refresh.core),
  }
}
