import { z } from 'zod'
import type { ZodOpenApiPathsObject } from 'zod-openapi'
import {
  VocabularyLearnedWordSchema,
  VocabularyLibrarySchema,
  VocabularyPageStatusSchema,
} from '../../packages/api-contracts/src/quran-vocabulary.ts'
import { accountDeletionRequestSchema } from '../../supabase/functions/account-deletion/handler.ts'
import { vocabularyLearningRequestSchema } from '../../supabase/functions/prototype-quran-vocabulary-learning/endpoint.ts'
import { accountDeletionPaths } from './account-deletion.mts'
import { learnedWordPaths } from './vocabulary-learning.mts'
import { apiError, jsonResponse } from './responses.mts'

const userAccess = { security: [{ userBearer: [] }] }

export const signedInPaths = {
  ...learnedWordPaths,
  ...accountDeletionPaths,
  '/functions/v1/account-deletion': {
    post: {
      ...userAccess,
      operationId: 'manageAccountDeletion',
      summary: 'Start, verify, cancel or confirm account deletion',
      tags: ['Account Deletion'],
      description: [
        'Shared by Prototype and Next. Requires an active signed-in session.',
        'The gateway verifies the JWT and the handler verifies the user and session.',
        'Browser requests must use the configured Prototype origin. Server requests can omit Origin.',
        'The prototype and playground app values select the same verification flow.',
      ].join(' '),
      requestBody: {
        required: true,
        content: {
          'application/json': { schema: accountDeletionRequestSchema },
        },
      },
      responses: {
        200: jsonResponse(
          'Verification succeeded or the request was cancelled.',
          z.object({ status: z.enum(['verified', 'cancelled']) }),
        ),
        201: jsonResponse(
          'Verification email sent by begin.',
          z.object({ status: z.literal('sent'), intent: z.uuid() }),
        ),
        202: jsonResponse(
          'Deletion is already in progress.',
          z.object({ status: z.literal('pending') }),
        ),
        204: { description: 'Deletion confirmed. Empty body.' },
        400: apiError('Malformed JSON or invalid action payload.'),
        401: apiError(
          'The handler requires authentication. Requests rejected by the gateway may use a platform error body.',
        ),
        403: {
          description: 'Browser origin rejected by the handler. Empty body.',
        },
        409: apiError('The deletion intent is invalid for this action.'),
        429: apiError('Too many verification requests.'),
        503: apiError('Verification or confirmation is unavailable.'),
      },
    },
  },
  '/functions/v1/prototype-quran-vocabulary-learning': {
    post: {
      ...userAccess,
      operationId: 'manageVocabularyLearning',
      summary: 'Read or change your learned vocabulary',
      tags: ['Quran Vocabulary Learning'],
      description: [
        'Owned by the Quran Vocabulary Learning prototype. The handler requires a signed-in, non-anonymous user.',
        'Browser requests must use an allowed Origin. Server requests can omit Origin.',
        'Send UTF-8 JSON of at most 4,096 bytes. Occurrences use chapter:verse:position, with chapter at most 114 and verse at most 286.',
      ].join(' '),
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: vocabularyLearningRequestSchema,
            example: { action: 'page', occurrences: ['1:1:1'] },
          },
        },
      },
      responses: {
        200: jsonResponse(
          'Library entries for library, occurrence statuses for page, a learned word for learn or undo, or a nullable removal receipt for remove.',
          z.union([
            VocabularyLibrarySchema,
            VocabularyPageStatusSchema,
            VocabularyLearnedWordSchema,
            z.object({ removalId: z.uuid().nullable() }),
          ]),
        ),
        400: apiError(
          'Unsupported media type, oversized or malformed body, or invalid action payload.',
        ),
        401: apiError('A signed-in, non-anonymous user is required.'),
        403: apiError('Browser origin rejected.'),
        409: apiError(
          'The removal changed and cannot be undone with this receipt.',
        ),
        422: apiError('The word is unavailable for the requested action.'),
        503: apiError('Vocabulary learning is temporarily unavailable.'),
      },
    },
  },
} satisfies ZodOpenApiPathsObject
