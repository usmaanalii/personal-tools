import type { createQuranFoundation } from './quran-foundation.ts'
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
export class ReaderHttpError extends Error {
  readonly status: number

  constructor(status: number) {
    super()
    this.status = status
  }
}

export class ReaderRateLimited extends Error {
  readonly seconds: number

  constructor(delay: string | null = null) {
    super()
    const seconds = Number(delay)

    this.seconds =
      Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86400
        ? seconds
        : 60
  }
}

export type ReadWord = (
  reference: WordReference,
  signal: AbortSignal,
) => Promise<QuranWord>

export type ReaderContent = {
  readonly readAudio?: ReturnType<typeof createQuranFoundation>['readAudio']
  readonly readStudy?: ReturnType<typeof createQuranFoundation>['readStudy']
  readonly readDetails?: ReturnType<typeof createQuranFoundation>['readDetails']
  readonly readSources?: ReturnType<typeof createQuranFoundation>['readSources']
  readonly readTranslation?: ReturnType<
    typeof createQuranFoundation
  >['readTranslation']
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
