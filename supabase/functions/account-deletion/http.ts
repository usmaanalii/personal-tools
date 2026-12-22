import {
  accountDeletionFunction,
  accountDeletionIntentsPath,
} from '../../../packages/api-contracts/src/account-deletion.ts'
import { buildProblemResponse } from '../../../packages/api-contracts/src/error.ts'

const functionPath = `/${accountDeletionFunction}`
const intentsPath = functionPath + accountDeletionIntentsPath

export function getDeletionPath(request: Request) {
  return new URL(request.url).pathname.replace(/^\/functions\/v1\//, '/')
}

export function isLegacyDeletionPath(path: string) {
  return path === '/' || path === functionPath || path === `${functionPath}/`
}

export function matchDeletionIntentRoute(path: string) {
  if (path === intentsPath) return { action: 'begin' } as const
  if (!path.startsWith(`${intentsPath}/`)) return undefined

  const [, id, action] =
    /^\/([^/]+)\/(verify|cancel|confirm)$/.exec(
      path.slice(intentsPath.length),
    ) ?? []
  if (action === 'verify' || action === 'cancel' || action === 'confirm') {
    return { action, id } as const
  }

  return undefined
}

const deletionProblems = {
  400: [
    'INVALID_REQUEST',
    'Bad Request',
    'Send a valid account deletion request.',
  ],
  401: [
    'AUTHENTICATION_REQUIRED',
    'Unauthorized',
    'Sign in to manage account deletion.',
  ],
  403: ['ORIGIN_NOT_ALLOWED', 'Forbidden', 'Use an approved browser origin.'],
  404: ['NOT_FOUND', 'Not Found', 'Use a supported account deletion path.'],
  405: [
    'METHOD_NOT_ALLOWED',
    'Method Not Allowed',
    'Use POST for this operation.',
  ],
  409: [
    'INVALID_INTENT',
    'Conflict',
    'This deletion intent cannot be used for this operation.',
  ],
  429: [
    'VERIFICATION_LIMITED',
    'Too Many Requests',
    'The verification request limit has been reached.',
  ],
  503: [
    'DELETION_UNAVAILABLE',
    'Service Unavailable',
    'Account deletion is temporarily unavailable.',
  ],
} as const

export function buildDeletionProblem(
  status: keyof typeof deletionProblems,
  headers?: HeadersInit,
) {
  const [code, title, detail] = deletionProblems[status]

  return buildProblemResponse({ status, code, title, detail }, headers ?? {})
}

export const accountDeletionOperationPaths = {
  begin: intentsPath,
  verify: `${intentsPath}/{id}/verify`,
  cancel: `${intentsPath}/{id}/cancel`,
  confirm: `${intentsPath}/{id}/confirm`,
} as const
