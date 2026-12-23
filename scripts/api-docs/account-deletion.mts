import type { ZodOpenApiPathsObject } from 'zod-openapi'
import {
  AccountDeletionCancelledSchema,
  AccountDeletionIntentParamsSchema,
  AccountDeletionPendingSchema,
  AccountDeletionSentSchema,
  AccountDeletionVerifiedSchema,
  BeginAccountDeletionSchema,
  VerifyAccountDeletionSchema,
} from '../../packages/api-contracts/src/account-deletion.ts'
import { accountDeletionOperationPaths } from '../../supabase/functions/account-deletion/http.ts'
import { jsonResponse, problemResponse } from './responses.mts'

const access = {
  security: [{ userBearer: [] }],
  tags: ['Account Deletion'],
  description: [
    'Requires a verified, active signed-in session.',
    'Only the initiating user and session can use an existing intent.',
    'Browser requests require the configured Prototype origin. Server requests may omit Origin.',
    'Responses use Cache-Control: no-store.',
    'JSON commands accept at most 4,096 request body bytes.',
  ].join(' '),
}
const intentParams = { path: AccountDeletionIntentParamsSchema }
const commonErrors = {
  400: problemResponse('INVALID_REQUEST. Invalid input for this operation.'),
  401: problemResponse(
    'AUTHENTICATION_REQUIRED. The gateway may return a different error body.',
  ),
  403: problemResponse('ORIGIN_NOT_ALLOWED. Browser origin rejected.'),
  405: problemResponse('METHOD_NOT_ALLOWED. Use POST.'),
  409: problemResponse(
    'INVALID_INTENT. The requested operation cannot use this intent.',
  ),
  503: problemResponse(
    'DELETION_UNAVAILABLE. Authentication, verification or deletion is temporarily unavailable.',
  ),
}
const verificationLimited = problemResponse(
  'VERIFICATION_LIMITED. The verification request limit has been reached.',
)
const pending = jsonResponse(
  'A deletion claim is active or the deletion outcome is still being reconciled.',
  AccountDeletionPendingSchema,
)

export const accountDeletionPaths = {
  [`/functions/v1${accountDeletionOperationPaths.begin}`]: {
    post: {
      ...access,
      operationId: 'createAccountDeletionIntent',
      summary: 'Create an intent and send a verification link',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: BeginAccountDeletionSchema } },
      },
      responses: {
        201: jsonResponse('Verification link sent.', AccountDeletionSentSchema),
        ...commonErrors,
        429: verificationLimited,
      },
    },
  },
  [`/functions/v1${accountDeletionOperationPaths.verify}`]: {
    post: {
      ...access,
      operationId: 'verifyAccountDeletionIntent',
      summary: 'Exchange a verification code for proof on this intent',
      requestParams: intentParams,
      requestBody: {
        required: true,
        content: {
          'application/json': { schema: VerifyAccountDeletionSchema },
        },
      },
      responses: {
        200: jsonResponse('Intent verified.', AccountDeletionVerifiedSchema),
        ...commonErrors,
        429: verificationLimited,
      },
    },
  },
  [`/functions/v1${accountDeletionOperationPaths.cancel}`]: {
    post: {
      ...access,
      operationId: 'cancelAccountDeletionIntent',
      summary: 'Cancel an unclaimed intent with an empty request body',
      requestParams: intentParams,
      responses: {
        200: jsonResponse('Intent cancelled.', AccountDeletionCancelledSchema),
        202: pending,
        ...commonErrors,
      },
    },
  },
  [`/functions/v1${accountDeletionOperationPaths.confirm}`]: {
    post: {
      ...access,
      operationId: 'confirmAccountDeletionIntent',
      summary:
        'Confirm deletion with a verified intent and an empty request body',
      requestParams: intentParams,
      responses: {
        202: pending,
        204: { description: 'Account deleted. Empty response body.' },
        ...commonErrors,
      },
    },
  },
} satisfies ZodOpenApiPathsObject
