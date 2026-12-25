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
