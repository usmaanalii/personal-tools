import { z } from 'zod'
import { buildApiErrorResponse } from '../../../packages/api-contracts/src/error.ts'
import {
  mushafPageNumberSchema,
  mushafPageSchema,
  pageOneSchema,
} from '../../../packages/api-contracts/src/quran-com-mushaf.ts'

type Config = {
  readonly databaseUrl: string
  readonly serviceKey: string
  readonly origins: readonly string[]
}

const publication = z.object({
  page: pageOneSchema,
  last_synced_at: z.iso.datetime({ offset: true }),
})
const freshnessWindowMs = 7 * 24 * 60 * 60 * 1000
const editionPublication = publication.extend({ page: mushafPageSchema })

export const mushafReadMethod = 'GET'
const numberedPagePrefix = '/pages/'
export const mushafReadPaths = {
  legacy: '/page-1',
  numbered: `${numberedPagePrefix}{page}`,
}
const numberedPageRoute = new RegExp(`^${numberedPagePrefix}([1-9]\\d*)$`)

export function createMushafReadHandler(config: Config) {
  const store = new URL('/rest/v1/quran_mushaf_page_one', config.databaseUrl)
  store.searchParams.set('singleton', 'eq.true')
  store.searchParams.set('select', 'last_synced_at,page:retained->page')

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('Origin') ?? ''

    if (!config.origins.includes(origin)) {
      return new Response(null, { status: 403, headers: { Vary: 'Origin' } })
    }

    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }

    const { pathname } = new URL(request.url)
    const route =
      /^\/(?:functions\/v1\/)?(?:quran-mushaf|quran-com-mushaf)(\/.*)$/.exec(
        pathname,
      )?.[1]
    const legacy = route === mushafReadPaths.legacy
    const requestedPage = numberedPageRoute.exec(route ?? '')?.[1]
    const number = legacy
      ? 1
      : mushafPageNumberSchema.safeParse(Number(requestedPage)).data

    if (number === undefined) {
      return buildApiErrorResponse('Mushaf page not found.', {
        status: 404,
        headers,
      })
    }

    if (request.method !== mushafReadMethod) {
      return buildApiErrorResponse('Method not allowed.', {
        status: 405,
        headers: { ...headers, Allow: mushafReadMethod },
      })
    }

    const target = legacy
      ? store
      : new URL('/rest/v1/rpc/quran_mushaf_read_page', config.databaseUrl)

    if (!legacy) target.searchParams.set('page_number', String(number))

    try {
      const response = await fetch(target, {
        headers: {
          apikey: config.serviceKey,
          Accept: legacy
            ? 'application/vnd.pgrst.object+json'
            : 'application/json',
        },
        redirect: 'error',
      })

      if (!response.ok) {
        throw new Error('Could not read the Mushaf publication')
      }

      const result: unknown = await response.json()
      const saved = legacy
        ? publication.parse(result)
        : editionPublication.parse(result)

      if ('number' in saved.page && saved.page.number !== number) {
        throw new Error('Unexpected Mushaf page identity')
      }

      if (Date.now() - Date.parse(saved.last_synced_at) >= freshnessWindowMs) {
        throw new Error('Mushaf edition is overdue for sync')
      }

      return Response.json(saved.page, { headers })
    } catch {
      return buildApiErrorResponse(`Mushaf page ${number} is unavailable.`, {
        status: 503,
        headers,
      })
    }
  }
}
