import type { z } from 'zod'
import type {
  Chapter,
  QuranWord,
  VersesResponse,
} from '../../../packages/api-contracts/src/quran-reading.ts'
import type {
  SearchQuerySchema,
  SearchResponse,
} from '../../../packages/api-contracts/src/quran-search.ts'
import type { WordReference } from '../../../packages/api-contracts/src/quran-word-details.ts'

export class ReaderContentNotFound extends Error {}
export class ReaderRateLimited extends Error {}

export type ReadWord = (
  reference: WordReference,
  signal: AbortSignal,
) => Promise<QuranWord>

export type ReaderContent = {
  readonly readChapters?: (signal: AbortSignal) => Promise<readonly Chapter[]>
  readonly readVersePage?: (
    chapter: number,
    page: number,
    signal: AbortSignal,
    includeWords: boolean,
  ) => Promise<VersesResponse>
  readonly readWord?: ReadWord
  readonly search?: (
    input: z.infer<typeof SearchQuerySchema>,
    signal: AbortSignal,
  ) => Promise<SearchResponse>
}
