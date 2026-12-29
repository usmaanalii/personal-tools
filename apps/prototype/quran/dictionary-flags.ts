import { useMutation, useQuery } from '@tanstack/react-query'
import * as z from 'zod'
import {
  MufradatEntryIdSchema,
  MufradatRequestSchema,
} from '@scratch-pages/api-contracts/quran-mufradat'
import { LaneEntryIdSchema } from '@scratch-pages/api-contracts/quran-lane'
import { useAccountToken } from '../src/app/prototype-layout'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { useAccountQueryClient } from '../src/app/use-account-query-client'

const flagSchema = z.object({
  dictionary: z.enum(['mufradat', 'lane', 'hans-wehr']),
  position: z.string().regex(/^\d+:\d+:\d+$/),
  arabic: z.string(),
  lookups: z.array(MufradatRequestSchema),
  articles: z.array(
    z.union([MufradatEntryIdSchema, LaneEntryIdSchema, z.int().positive()]),
  ),
  status: z.string(),
  note: z.string(),
})

export const browserFlags = flagSchema
  .extend({
    dictionary: flagSchema.shape.dictionary.default('mufradat'),
  })
  .array()

export type Flag = z.infer<typeof flagSchema>
const accountFlag = flagSchema.extend({ resolved: z.boolean() })
type AccountFlag = z.infer<typeof accountFlag>

type Change = {
  readonly action: 'save' | 'remove' | 'resolve' | 'reopen'
  readonly flag: Flag
}

type FlagKey = Pick<Flag, 'position' | 'dictionary'>

function matchingParams(key: FlagKey) {
  return new URLSearchParams({
    dictionary: 'eq.' + key.dictionary,
    position: 'eq.' + key.position,
  })
}

function writeOptions(
  action: Change['action'],
  flag: Flag,
  current: AccountFlag | undefined,
) {
  if (!current && action !== 'save') throw new Error('Missing flag')

  switch (action) {
    case 'remove':
      return { method: 'DELETE' }
    case 'resolve':
    case 'reopen':
      return {
        method: 'PATCH',
        body: JSON.stringify({ resolved: action === 'resolve' }),
      }
    case 'save':
      if (current && !current.resolved)
        return { method: 'PATCH', body: JSON.stringify(flag) }

      return {
        method: current ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...flag, resolved: false }),
      }
  }
}

function sameFlag(left: Flag, right: Flag) {
  return (
    left.dictionary === right.dictionary && left.position === right.position
  )
}

async function requestFlags(
  token: string,
  params: URLSearchParams,
  options: RequestInit,
) {
  const config = getSupabaseConfig()

  if (!config) throw new Error('Account flags unavailable')

  const url = new URL(
    '/rest/v1/quran_reader_dictionary_flags',
    config.supabaseUrl,
  )
  params.set(
    'select',
    'dictionary,position,arabic,lookups,articles,status,note,resolved',
  )
  url.search = params.toString()

  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    redirect: 'error',
    headers: {
      apikey: config.supabasePublishableKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
  })

  if (!response.ok) throw new Error('Flag request failed')

  return accountFlag.array().parse(await response.json())
}

async function loadFlags(token: string, signal: AbortSignal) {
  const limit = 100
  async function loadPage(offset: number): Promise<AccountFlag[]> {
    const params = new URLSearchParams({
      order: 'created_at.desc,dictionary,position',
      offset: String(offset),
      limit: String(limit),
    })
    const page = await requestFlags(token, params, { signal })

    if (page.length < limit) return page

    return page.concat(await loadPage(offset + limit))
  }

  return loadPage(0)
}

export function useAccountFlags(account: string, selection?: FlagKey) {
  const client = useAccountQueryClient()
  const token = useAccountToken()
  const queryKey = ['dictionary-flags', account, selection]

  async function authorize() {
    if (!token) throw new Error('Sign in required')

    return token(account)
  }

  const query = useQuery(
    {
      queryKey,
      queryFn: async ({ signal }) => {
        const access = await authorize()

        if (selection)
          return requestFlags(access, matchingParams(selection), { signal })

        return loadFlags(access, signal)
      },
    },
    client,
  )

  const change = useMutation(
    {
      networkMode: 'always',
      mutationFn: async ({ flag, action }: Change) => {
        const current = query.data?.find((item) => sameFlag(item, flag))
        const params = current ? matchingParams(flag) : new URLSearchParams()
        const rows = await requestFlags(
          await authorize(),
          params,
          writeOptions(action, flag, current),
        )

        if (rows.length !== 1 || !rows[0] || !sameFlag(rows[0], flag))
          throw new Error('Flag not saved')

        return rows[0]
      },
      onSuccess: (saved, { action }) => {
        const others =
          query.data?.filter((item) => !sameFlag(item, saved)) ?? []

        client.setQueryData(
          queryKey,
          action === 'remove' ? others : [saved, ...others],
        )
      },
    },
    client,
  )

  return { query, change }
}
