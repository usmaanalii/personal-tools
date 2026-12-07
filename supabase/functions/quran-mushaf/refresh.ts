import { z } from 'zod'
import { readProviderToken } from '../quran/provider.ts'
import { pageOneSchema } from '../../../packages/api-contracts/src/quran-mushaf.ts'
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

export const retainedPageSchema = z.union([
  z.object({ checkpoint: checkpointSchema, page: pageOneSchema }),
  z.object({
    checkpoint: checkpointSchema,
    page: z.null(),
    unpublished: z.array(z.enum(resources)).nonempty(),
  }),
])

type RetainedPage = z.infer<typeof retainedPageSchema>

async function getJson(url: string, headers: HeadersInit): Promise<unknown> {
  const response = await fetch(url, { headers, redirect: 'error' })

  if (!response.ok)
    throw new Error(`Quran Foundation Content Sync returned ${response.status}`)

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

export async function refreshPageOne(
  { clientId, clientSecret }: Credentials,
  previous: RetainedPage | null,
): Promise<RetainedPage> {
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
  const params = new URLSearchParams({
    resources: 'mushafs:1,5;quran_core:1',
    per_page: '100',
    ...(previous ? { sync_token: previous.checkpoint } : { bootstrap: 'true' }),
  })
  const { checkpoint, mutations } = await readFeed(params, headers)

  if (
    previous &&
    mutations.every((mutation) => mutation.type === 'RESOURCE_UPDATE')
  ) {
    return { ...previous, checkpoint }
  }

  const advertised = new Set(
    mutations.map(
      (mutation) => `${mutation.resource_group}/${mutation.resource_id}`,
    ),
  )

  if (!previous && !resources.every((resource) => advertised.has(resource))) {
    throw new Error('Quran Foundation Content Sync bootstrap is incomplete')
  }

  const availability = new Map<string, boolean>(
    previous?.page === null
      ? previous.unpublished.map((resource) => [resource, false])
      : [],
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
    return { checkpoint, page: null, unpublished }
  }

  const [layout, hafs, core] = await Promise.all(
    resources.map((resource) =>
      getJson(`${contentBase}/resources/snapshots/${resource}`, headers),
    ),
  )

  return {
    checkpoint,
    page: buildPageOne(layout, hafs, core),
  }
}
