import type {
  ZodOpenApiOperationObject,
  ZodOpenApiPathsObject,
} from 'zod-openapi'
import {
  CoverageLookupRequestSchema,
  CoverageLookupResponseSchema,
} from '../../packages/api-contracts/src/quran-coverage.ts'
import {
  LanePageRequestSchema,
  LanePageResponseSchema,
  LaneRequestSchema,
  LaneResponseSchema,
} from '../../packages/api-contracts/src/quran-lane.ts'
import {
  MufradatCompleteResponseSchema,
  MufradatRequestSchema,
  MufradatResponseSchema,
} from '../../packages/api-contracts/src/quran-mufradat.ts'
import {
  ChapterCatalogueSchema,
  ChaptersResponseSchema,
  VersesRequestSchema,
  VersesResponseSchema,
} from '../../packages/api-contracts/src/quran-reading.ts'
import {
  SearchQuerySchema,
  SearchResponseSchema,
} from '../../packages/api-contracts/src/quran-search.ts'
import {
  VerseWordFieldSchema,
  VerseWordFieldsQuerySchema,
  WordDetailsQuerySchema,
  WordDetailsResponseSchema,
} from '../../packages/api-contracts/src/quran-word-details.ts'
import { apiError, jsonResponse, problemResponse } from './responses.mts'
import { chapterCataloguePath } from '../../supabase/functions/quran-reader/routes.ts'

const tag = 'Quran Reader'
const dictionaryTag = 'Dictionaries'
const origin = 'An allowed Origin header is required.'
const queryRules = 'Send only documented query parameters, each at most once.'
const unavailable = apiError('Content or the relevant source is unavailable.')
const providerFailure = { 502: apiError('Upstream content request failed.') }

const verseCoordinates =
  'Use decimal integers without a leading zero, sign or whitespace.'
const wordFields = VerseWordFieldsQuerySchema.describe(
  `Comma-separated unique selectors: ${VerseWordFieldSchema.options.join(', ')}. Use wordFields or include.`,
)
const verseQuery = VersesRequestSchema.extend({
  wordFields,
  include: VerseWordFieldsQuerySchema.describe(
    'Alias for wordFields. Supply only one of these two parameters.',
  ),
})

function readerGet({
  responses,
  tags = [tag],
  ...operation
}: ZodOpenApiOperationObject) {
  return {
    get: {
      ...operation,
      security: [],
      tags,
      responses: {
        400: apiError('Invalid content request or query parameters.'),
        403: { description: 'Origin rejected. Empty body.' },
        429: {
          ...apiError(
            'The handler budget or an upstream rate limit was reached.',
          ),
          headers: {
            'Retry-After': {
              description:
                'Seconds to wait when the handler budget was reached.',
              schema: { type: 'integer', example: 60 },
            },
          },
        },
        503: unavailable,
        ...responses,
      },
    },
  }
}

const passThrough = {
  description: 'JSON in the Quran Foundation provider format.',
  content: { 'application/json': {} },
}

export const readerReferencePaths = {
  [`/functions/v1/quran-reader/${chapterCataloguePath}`]: readerGet({
    operationId: 'listQuranChapterCatalogue',
    summary: 'List the Quran chapter catalogue',
    description:
      'Returns up to 114 unique chapters in source order. Server requests can omit Origin. Browsers need an allowed Origin. Query parameters are rejected.',
    responses: {
      200: jsonResponse('Chapter catalogue', ChapterCatalogueSchema),
      400: problemResponse(
        'INVALID_QUERY. Query parameters are not supported.',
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
          'RATE_LIMITED. The handler budget or upstream rate limit was reached.',
        ),
        headers: {
          'Retry-After': {
            description: 'Seconds to wait when the handler budget was reached.',
            schema: { type: 'integer', example: 60 },
          },
        },
      },
      502: problemResponse(
        'UPSTREAM_UNAVAILABLE. Chapter content could not be retrieved or validated.',
      ),
      503: problemResponse(
        'CONTENT_UNAVAILABLE. Chapter content is not configured.',
      ),
    },
  }),
} satisfies ZodOpenApiPathsObject

export const readerPaths = {
  '/functions/v1/quran-reader/v2/chapters': readerGet({
    operationId: 'getQuranChapters',
    summary: 'List Quran chapters',
    description:
      'Server requests can omit Origin. Browsers need an allowed Origin. Query parameters are rejected, and chapter identifiers are unique.',
    responses: {
      200: jsonResponse('Chapters', ChaptersResponseSchema, {
        chapters: [
          {
            id: 1,
            name: 'Al-Fatihah',
            arabic: 'الفاتحة',
            meaning: 'The Opening',
            verses: 7,
            place: 'Meccan',
          },
        ],
      }),
      ...providerFailure,
    },
  }),
  '/functions/v1/quran-reader/v2/verses': readerGet({
    operationId: 'getQuranVerses',
    summary: 'Read a page of Quran verses',
    description: [
      origin,
      queryRules,
      verseCoordinates,
      'Use wordFields or include with unique selectors. Word positions are sequential. The next page, when present, is the current page plus one. Client readers can discard malformed optional word data or substitute temporarily_unavailable for malformed grammar.',
    ].join(' '),
    requestParams: { query: verseQuery },
    responses: {
      200: jsonResponse('Verse page', VersesResponseSchema),
      ...providerFailure,
    },
  }),
  '/functions/v1/quran-reader/v2/search': readerGet({
    operationId: 'searchQuran',
    summary: 'Search Quran text or translation',
    description: [
      origin,
      queryRules,
      'The query is trimmed. Arabic match ranges are optional and must be ordered, non-overlapping UTF-16 ranges on word boundaries. Invalid ranges are discarded.',
    ].join(' '),
    requestParams: { query: SearchQuerySchema },
    responses: {
      200: jsonResponse('Search outcome', SearchResponseSchema),
      ...providerFailure,
    },
  }),
  '/functions/v1/quran-reader/v2/word-details': readerGet({
    operationId: 'getQuranWordDetails',
    summary: 'Read details for a Quran word',
    description: [
      origin,
      queryRules,
      'Use wordFields or include with unique comma-separated selectors from grammar, lane and mufradat. A lookup index or cursor requires its corresponding selector. Continuations are tied to the lookup and can expire.',
    ].join(' '),
    requestParams: { query: WordDetailsQuerySchema },
    responses: {
      200: jsonResponse('Word details', WordDetailsResponseSchema),
      404: apiError('The word occurrence does not exist.'),
      ...providerFailure,
    },
  }),
  '/functions/v1/quran-reader/v2/coverage/lookup': readerGet({
    operationId: 'lookupQuranCoverage',
    summary: 'Look up dictionary coverage by Quran word or root',
    tags: [tag, dictionaryTag],
    description: [
      origin,
      queryRules,
      'Use Arabic letters and marks for the query. The word mode accepts a continuation from the same lookup. Root mode cannot use a cursor.',
    ].join(' '),
    requestParams: { query: CoverageLookupRequestSchema },
    responses: {
      200: jsonResponse('Word or root coverage', CoverageLookupResponseSchema),
    },
  }),
  '/functions/v1/quran-reader/v2/dictionary': readerGet({
    operationId: 'lookupLaneLegacy',
    summary: 'Look up Lane dictionary entries in the compatibility format',
    tags: [tag, dictionaryTag],
    deprecated: true,
    description: `${origin} ${queryRules} Supply a root, lemma or both. Use /v2/dictionary/entries for paginated matches.`,
    requestParams: { query: LaneRequestSchema },
    responses: { 200: jsonResponse('Lane lookup', LaneResponseSchema) },
  }),
  '/functions/v1/quran-reader/v2/dictionary/entries': readerGet({
    operationId: 'listLaneEntries',
    summary: 'List paginated Lane dictionary entries',
    tags: [tag, dictionaryTag],
    description: `${origin} ${queryRules} Supply a root, lemma or both. A cursor is tied to its lookup and can expire.`,
    requestParams: { query: LanePageRequestSchema },
    responses: { 200: jsonResponse('Lane entries', LanePageResponseSchema) },
  }),
  '/functions/v1/quran-reader/v2/mufradat': readerGet({
    operationId: 'lookupMufradatLegacy',
    summary: 'Look up Mufradat in the compatibility format',
    tags: [tag, dictionaryTag],
    deprecated: true,
    description: `${origin} ${queryRules} Supply a root, lemma or both. Use /v2/mufradat/entries for all verified matches.`,
    requestParams: { query: MufradatRequestSchema },
    responses: { 200: jsonResponse('Mufradat lookup', MufradatResponseSchema) },
  }),
  '/functions/v1/quran-reader/v2/mufradat/entries': readerGet({
    operationId: 'listMufradatEntries',
    summary: 'List verified Mufradat entries',
    tags: [tag, dictionaryTag],
    description: `${origin} ${queryRules} Supply a root, lemma or both.`,
    requestParams: { query: MufradatRequestSchema },
    responses: {
      200: jsonResponse('Mufradat entries', MufradatCompleteResponseSchema),
    },
  }),
  '/functions/v1/quran-reader/chapters': readerGet({
    operationId: 'getQuranChaptersLegacy',
    summary: 'List chapters in the provider format',
    deprecated: true,
    description: `${origin} Query parameters are rejected. The response keeps the provider schema. Use /v2/chapters for the versioned contract.`,
    responses: { 200: passThrough, ...providerFailure },
  }),
  '/functions/v1/quran-reader/verses': readerGet({
    operationId: 'getQuranVersesLegacy',
    summary: 'Read verses in the provider format',
    deprecated: true,
    description: `${origin} ${queryRules} ${verseCoordinates} The response keeps the provider schema. Use /v2/verses for the versioned contract.`,
    requestParams: { query: VersesRequestSchema },
    responses: { 200: passThrough, ...providerFailure },
  }),
} satisfies ZodOpenApiPathsObject
