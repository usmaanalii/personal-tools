import {
  AudioQuerySchema,
  AudioSchema,
  StudyQuerySchema,
  StudySchema,
  DetailQuerySchema,
  DetailSchema,
  ExplorerSourcesSchema,
  TranslationQuerySchema,
  TranslationSchema,
} from '../../packages/api-contracts/src/quran-explorer.ts'
import type {
  ZodOpenApiOperationObject,
  ZodOpenApiPathsObject,
} from 'zod-openapi'
import {
  CoverageLookupRequestSchema,
  CoveragePageResponseSchema,
} from '../../packages/api-contracts/src/quran-coverage.ts'
import {
  LaneCollectionSchema,
  LanePageRequestSchema,
} from '../../packages/api-contracts/src/quran-lane.ts'
import {
  MufradatCollectionSchema,
  MufradatPageRequestSchema,
} from '../../packages/api-contracts/src/quran-mufradat.ts'
import {
  ChapterCatalogueSchema,
  VersePagePathSchema,
  VersePageQuerySchema,
  VersePageSchema,
} from '../../packages/api-contracts/src/quran-reading.ts'
import {
  SearchPageQuerySchema,
  SearchPageResponseSchema,
} from '../../packages/api-contracts/src/quran-search.ts'
import {
  WordOccurrencePathSchema,
  WordOccurrenceQuerySchema,
  WordOccurrenceResponseSchema,
} from '../../packages/api-contracts/src/quran-word-details.ts'
import { jsonResponse, problemResponse } from './responses.mts'
import {
  acceptsRequestWithoutOrigin,
  chapterCataloguePath,
  coveragePath,
  laneCollectionPath,
  mufradatCollectionPath,
  readerReadMethod,
  searchPagePath,
  audioPath,
  studyPath,
  detailsPath,
  sourcesPath,
  translationPath,
  versePagePath,
  wordOccurrencePath,
} from '../../supabase/functions/quran-reader/routes.ts'

export const readerTag = 'Quran Translation & Grammar'
const dictionaryTag = 'Dictionaries'

function describeOrigin(path: string) {
  return acceptsRequestWithoutOrigin(readerReadMethod, path)
    ? 'Server requests can omit Origin. Browsers need an allowed Origin.'
    : 'An allowed Origin header is required.'
}

const chapterHeaders = {
  'X-Request-Id': {
    description:
      'Fresh server UUID exposed to allowed browser origins through Access-Control-Expose-Headers. Send no request ID.',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  },
} as const

const retryAfter = {
  description:
    'Seconds to wait after the local budget is reached. Explorer also returns a delay for upstream rate limits. Exposed to allowed browser origins.',
  schema: { type: 'integer', example: 60 },
} as const

const queryRules = 'Send only documented query parameters, each at most once.'
const verseCoordinates =
  'Use decimal integers without a leading zero, sign or whitespace.'
function readerGet({
  responses,
  tags = [readerTag],
  ...operation
}: ZodOpenApiOperationObject) {
  return {
    get: {
      ...operation,
      security: [],
      tags,
      responses,
    },
  }
}

function readerV3Get({ responses, ...operation }: ZodOpenApiOperationObject) {
  return readerGet({
    ...operation,
    responses: {
      400: problemResponse(
        'INVALID_QUERY or INVALID_CURSOR. The query or continuation is invalid.',
      ),
      403: problemResponse('ORIGIN_NOT_ALLOWED. The origin was rejected.'),
      405: {
        ...problemResponse(
          'METHOD_NOT_ALLOWED. Only GET and OPTIONS are accepted.',
        ),
        headers: {
          Allow: { schema: { type: 'string', example: 'GET, OPTIONS' } },
        },
      },
      429: {
        ...problemResponse(
          'RATE_LIMITED. The handler budget or an upstream rate limit was reached.',
        ),
        headers: {
          'Retry-After': retryAfter,
        },
      },
      503: problemResponse(
        'CONTENT_UNAVAILABLE. A required source is unavailable.',
      ),
      ...responses,
    },
  })
}

export const readerReferencePaths = {
  [`/functions/v1/quran-reader/${audioPath}`]: readerV3Get({
    operationId: 'getExplorerAudio',
    summary: 'Inspect recitation audio and timing for a selected aayah',
    description: `Choose an aayah, playback mode and source ID. Times are in milliseconds. ${describeOrigin(audioPath)} ${queryRules}`,
    requestParams: { query: AudioQuerySchema },
    responses: {
      200: jsonResponse('Selected audio', AudioSchema),
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. The recording could not be verified.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${studyPath}`]: readerV3Get({
    operationId: 'getExplorerStudy',
    summary: 'Inspect Arabic and English study sources for one aayah',
    description: `Choose a listed resource ID or study view. Returns a filtered projection and the provider path. ${describeOrigin(studyPath)} ${queryRules}`,
    requestParams: { query: StudyQuerySchema },
    responses: {
      200: jsonResponse('Study results', StudySchema),
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. Study results could not be verified.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${detailsPath}`]: readerV3Get({
    operationId: 'getExplorerDetails',
    summary: 'Inspect Quran text, structure and word meanings',
    description: `Select an aayah and view. Returns the provider request path and selected response fields. ${describeOrigin(detailsPath)} ${queryRules}`,
    requestParams: { query: DetailQuerySchema },
    responses: {
      200: jsonResponse('Selected details', DetailSchema),
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. Details could not be verified.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${sourcesPath}`]: readerV3Get({
    operationId: 'listExplorerSources',
    summary: 'List Arabic and English Quran Foundation sources',
    description: `Returns resource IDs scoped to each group. No query parameters. ${describeOrigin(sourcesPath)}`,
    responses: {
      200: jsonResponse('Source listings', ExplorerSourcesSchema),
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. Resource metadata could not be verified.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${translationPath}`]: readerV3Get({
    operationId: 'getExplorerTranslation',
    summary: 'Read one Saheeh International translation',
    description: `Pass an aayah key such as 2:120. Resource 20 returns plain text without notes. ${describeOrigin(translationPath)} ${queryRules}`,
    requestParams: { query: TranslationQuerySchema },
    responses: {
      200: jsonResponse('Selected translation', TranslationSchema),
      404: problemResponse(
        'TRANSLATION_NOT_FOUND. No translation exists for this aayah.',
      ),
      502: problemResponse(
        'INVALID_TRANSLATION for an unexpected record or UPSTREAM_UNAVAILABLE for a failed request.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${chapterCataloguePath}`]: readerGet({
    operationId: 'listQuranChapterCatalogue',
    summary: 'List the Quran chapter catalogue',
    description: `Returns up to 114 unique chapters in source order. ${describeOrigin(chapterCataloguePath)} Query parameters are rejected.`,
    responses: {
      200: {
        ...jsonResponse('Chapter catalogue', ChapterCatalogueSchema),
        headers: chapterHeaders,
      },
      400: {
        ...problemResponse(
          'INVALID_QUERY. Query parameters are not supported.',
        ),
        headers: chapterHeaders,
      },
      403: problemResponse('ORIGIN_NOT_ALLOWED. The origin was rejected.'),
      405: {
        ...problemResponse(
          'METHOD_NOT_ALLOWED. Only GET and OPTIONS are accepted.',
        ),
        headers: {
          ...chapterHeaders,
          Allow: { schema: { type: 'string', example: 'GET, OPTIONS' } },
        },
      },
      429: {
        ...problemResponse(
          'RATE_LIMITED. The handler budget or upstream rate limit was reached.',
        ),
        headers: {
          ...chapterHeaders,
          'Retry-After': retryAfter,
        },
      },
      502: {
        ...problemResponse(
          'UPSTREAM_UNAVAILABLE. Chapter content could not be retrieved or validated.',
        ),
        headers: chapterHeaders,
      },
      503: {
        ...problemResponse(
          'CONTENT_UNAVAILABLE. Chapter content is not configured.',
        ),
        headers: chapterHeaders,
      },
    },
  }),
  [`/functions/v1/quran-reader/${versePagePath}`]: readerGet({
    operationId: 'getQuranVersePage',
    summary: 'Read a page of Quran verses',
    description: `${describeOrigin(versePagePath)} ${queryRules} ${verseCoordinates} Each page contains up to 20 verses. The translation is attributed plain text. Request words, grammar, lane or mufradat with a comma-separated include. Missing optional word data does not prevent whole-verse reading.`,
    requestParams: { path: VersePagePathSchema, query: VersePageQuerySchema },
    responses: {
      200: jsonResponse('Quran verse page', VersePageSchema),
      400: problemResponse('INVALID_QUERY. Invalid chapter, page or include.'),
      403: problemResponse('ORIGIN_NOT_ALLOWED. The origin was rejected.'),
      405: {
        ...problemResponse(
          'METHOD_NOT_ALLOWED. Only GET and OPTIONS are accepted.',
        ),
        headers: {
          Allow: { schema: { type: 'string', example: 'GET, OPTIONS' } },
        },
      },
      429: {
        ...problemResponse(
          'RATE_LIMITED. The handler budget or an upstream rate limit was reached.',
        ),
        headers: {
          'Retry-After': retryAfter,
        },
      },
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. Verse content could not be retrieved or validated.',
      ),
      503: problemResponse(
        'CONTENT_UNAVAILABLE. Verse content is not configured.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${searchPagePath}`]: readerV3Get({
    operationId: 'searchQuranAyahsV3',
    summary: 'Search the Quran in Arabic or English',
    description: `${describeOrigin(searchPagePath)} ${queryRules} Up to 20 ayat in provider result order with attributed plain text. Arabic match offsets are half-open UTF-16 offsets on word boundaries. A continuation is bound to the normalized query, language and cursor format revision.`,
    requestParams: { query: SearchPageQuerySchema },
    responses: {
      200: jsonResponse(
        'Search results or unavailable search',
        SearchPageResponseSchema,
        { status: 'ready', items: [], nextCursor: null, coverage: 'unknown' },
      ),
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. Search content could not be retrieved or validated.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${coveragePath}`]: readerV3Get({
    operationId: 'lookupQuranCoverageV3',
    summary: 'Look up word or root coverage',
    description: `${describeOrigin(coveragePath)} ${queryRules} Word mode returns up to 25 canonical occurrences. Root mode returns counts without continuation. A word cursor is bound to the lookup and Corpus revision.`,
    requestParams: { query: CoverageLookupRequestSchema },
    responses: {
      200: jsonResponse(
        'Corpus and dictionary coverage',
        CoveragePageResponseSchema,
        {
          mode: 'root',
          root: 'كون',
          total: 0,
          lane: { status: 'missing' },
          mufradat: { status: 'missing' },
        },
      ),
    },
  }),
  [`/functions/v1/quran-reader/${wordOccurrencePath}`]: readerV3Get({
    operationId: 'getQuranWordOccurrenceV3',
    summary: 'Read an attributed Quran word occurrence with selected sources',
    description: `${describeOrigin(wordOccurrencePath)} ${queryRules} ${verseCoordinates} Include grammar, lane or mufradat as needed. Dictionary lookups and continuations require the corresponding include selector. An Arabic expectation can verify the occurrence.`,
    requestParams: {
      path: WordOccurrencePathSchema,
      query: WordOccurrenceQuerySchema,
    },
    responses: {
      200: jsonResponse('Quran word occurrence', WordOccurrenceResponseSchema),
      404: problemResponse(
        'OCCURRENCE_NOT_FOUND. The occurrence is absent or its Arabic does not match.',
      ),
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. Word content could not be retrieved or validated.',
      ),
    },
  }),
  [`/functions/v1/quran-reader/${laneCollectionPath}`]: readerV3Get({
    operationId: 'listLaneEntriesV3',
    summary: 'List exact matches from Lane’s Arabic-English Lexicon',
    tags: [readerTag, dictionaryTag],
    description: `${describeOrigin(laneCollectionPath)} ${queryRules} Supply a root, lemma or both. Each page has up to 12 indexed entries with stable identity and lookup provenance. Entry IDs support recovery across partial failures. A cursor is tied to its lookup and revision.`,
    requestParams: { query: LanePageRequestSchema },
    responses: { 200: jsonResponse('Lane collection', LaneCollectionSchema) },
  }),
  [`/functions/v1/quran-reader/${mufradatCollectionPath}`]: readerV3Get({
    operationId: 'listMufradatEntriesV3',
    summary: 'List exact matches from Al-Mufradāt',
    tags: [readerTag, dictionaryTag],
    description: `${describeOrigin(mufradatCollectionPath)} ${queryRules} Supply a root, lemma or both. Each page has up to four articles in source order. A cursor is tied to its lookup and revision.`,
    requestParams: { query: MufradatPageRequestSchema },
    responses: {
      200: jsonResponse('Mufradāt collection', MufradatCollectionSchema),
    },
  }),
} satisfies ZodOpenApiPathsObject
