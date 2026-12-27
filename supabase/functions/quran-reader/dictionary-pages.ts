import type {
  LaneMatch,
  LanePageRequest,
  LanePageResponse,
} from '../../../packages/api-contracts/src/quran-lane.ts'
import type {
  MufradatEntry,
  MufradatRequest,
} from '../../../packages/api-contracts/src/quran-mufradat.ts'

export class InvalidDictionaryCursor extends Error {}

export function getLanePageSummary({ entryIds, entries }: LanePageResponse) {
  const total = entryIds.length

  if (entries.some(({ entry }) => !entry))
    return { total, status: 'temporarily_unavailable' }

  if (total === 0) return { total, status: 'missing' }

  return { total, status: total === 1 ? 'available' : 'ambiguous' }
}

export function buildLaneItems(
  entries: LanePageResponse['entries'],
  fallbackMatch: LaneMatch | undefined,
) {
  return entries.map(({ id, entry, match }) => {
    if (entry) return { ...entry, match }

    return {
      id,
      status: 'temporarily_unavailable',
      match: match ?? fallbackMatch,
    }
  })
}

export type DictionaryPages = {
  readonly lane?: {
    readonly page: (
      query: LanePageRequest,
      signal: AbortSignal,
    ) => Promise<LanePageResponse & { readonly match: LaneMatch | undefined }>
  }
  readonly mufradat?: {
    readonly page: (
      query: MufradatRequest,
      cursor: string | undefined,
      signal: AbortSignal,
    ) => Promise<{
      readonly entries: readonly MufradatEntry[]
      readonly match: LaneMatch | undefined
      readonly total: number
      readonly revision: string
      readonly nextCursor: string | null
    }>
  }
}
