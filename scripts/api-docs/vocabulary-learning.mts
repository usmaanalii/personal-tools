import type { ZodOpenApiPathsObject } from 'zod-openapi'
import {
  VocabularyStatusRequestSchema,
  VocabularyLearnedWordPathSchema,
  VocabularyLearnedWordSchema,
  VocabularyLibraryQuerySchema,
  VocabularyLibrarySearchPageSchema,
  vocabularyLearningFunction,
  VocabularyRemovalReceiptSchema,
  VocabularyStatusResponseSchema,
  VocabularyUndoRemovalPathSchema,
} from '../../packages/api-contracts/src/quran-vocabulary.ts'
import { vocabularyLearningPaths } from '../../supabase/functions/prototype-quran-vocabulary-tracker/routes.ts'
import { jsonResponse, problemResponse } from './responses.mts'

const prefix = `/functions/v1/${vocabularyLearningFunction}`
const access = {
  security: [{ userBearer: [] }],
  tags: ['Quran Vocabulary Tracker'],
  description:
    'Requires a verified, signed-in, non-anonymous user. The session determines the owner. Responses use Cache-Control: no-store. Browser requests require an approved origin.',
}
const commonErrors = {
  400: problemResponse(
    'INVALID_REQUEST. Invalid input, unexpected parameters or a continuation bound to another owner or page size.',
  ),
  401: problemResponse(
    'AUTHENTICATION_REQUIRED. An active, non-anonymous session is required. The platform may return a different error format.',
  ),
  403: problemResponse(
    'ORIGIN_NOT_ALLOWED. The browser origin is outside the allowlist.',
  ),
  405: problemResponse('METHOD_NOT_ALLOWED. Use the documented method.'),
  503: problemResponse(
    'LEARNING_UNAVAILABLE. Account verification, learning sources or storage are unavailable.',
  ),
}
const occurrenceUnavailable = problemResponse(
  'OCCURRENCE_UNAVAILABLE. The server cannot resolve the occurrence or lacks the authoritative meaning required to learn it.',
)

export const learnedWordPaths = {
  [prefix + vocabularyLearningPaths.library.path]: {
    get: {
      ...access,
      operationId: 'listLearnedWords',
      summary:
        'Read a page of active learned words with optional search, filters and grouping',
      requestParams: { query: VocabularyLibraryQuerySchema },
      responses: {
        200: jsonResponse(
          'Send sort=recent to request the searchable library with global chapter options. Grouped items carry a group key and full filtered membership count. Quran.com spelling is the default for grammar and roots. Use matching=qul for QUL Mushaf spelling. Continue with the same options and nextCursor. Existing clients without search options retain ordinal enumeration.',
          VocabularyLibrarySearchPageSchema.partial({
            chapters: true,
            hasUnavailableAnnotations: true,
          }),
        ),
        ...commonErrors,
        400: problemResponse(
          'INVALID_REQUEST for invalid query parameters. INVALID_CURSOR for invalid, mismatched or stale search continuations. Restart a stale search at the first page.',
        ),
      },
    },
  },
  [prefix + vocabularyLearningPaths.status.path]: {
    post: {
      ...access,
      operationId: 'listVocabularyOccurrenceStatuses',
      summary: 'Check the learning status of up to 200 occurrences',
      requestBody: {
        required: true,
        content: {
          'application/json': { schema: VocabularyStatusRequestSchema },
        },
        description: 'At most 4,096 bytes of UTF-8 JSON.',
      },
      responses: {
        200: jsonResponse(
          'Statuses in input order. Unresolved occurrences have no verified identity. Set includePractice to request the exact miss or the earliest due miss with the same verified identity. Mark only a matching occurrence. An unavailable practice lookup preserves Known status.',
          VocabularyStatusResponseSchema,
        ),
        ...commonErrors,
      },
    },
  },
  [prefix + vocabularyLearningPaths.learn.path]: {
    put: {
      ...access,
      operationId: 'learnVocabularyOccurrence',
      summary:
        'Set the resolved word identity to learned with an empty request body',
      requestParams: { path: VocabularyLearnedWordPathSchema },
      responses: {
        200: jsonResponse(
          'The recorded occurrence and learning time. Repeated learning preserves the existing record.',
          VocabularyLearnedWordSchema,
        ),
        ...commonErrors,
        422: occurrenceUnavailable,
      },
    },
  },
  [prefix + vocabularyLearningPaths.remove.path]: {
    post: {
      ...access,
      operationId: 'removeLearnedWord',
      summary: 'Remove a learned word with an empty request body',
      requestParams: { path: VocabularyLearnedWordPathSchema },
      responses: {
        200: jsonResponse(
          'Receipt for this removal, the same receipt when repeated, or null if the word has no record.',
          VocabularyRemovalReceiptSchema,
        ),
        ...commonErrors,
        422: occurrenceUnavailable,
      },
    },
  },
  [prefix + vocabularyLearningPaths.undo.path]: {
    post: {
      ...access,
      operationId: 'undoLearnedWordRemoval',
      summary: 'Undo the identified removal with an empty request body',
      requestParams: { path: VocabularyUndoRemovalPathSchema },
      responses: {
        200: jsonResponse(
          'The restored occurrence and original learning time.',
          VocabularyLearnedWordSchema,
        ),
        ...commonErrors,
        409: problemResponse(
          'REMOVAL_CHANGED. A newer change superseded the receipt.',
        ),
        422: occurrenceUnavailable,
      },
    },
  },
} satisfies ZodOpenApiPathsObject
