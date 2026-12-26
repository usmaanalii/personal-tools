export type CallbackResult =
  | 'complete'
  | 'cancelled'
  | 'failed'
  | 'link-expired'

export type AuthCallback =
  | { readonly kind: 'code'; readonly code: string }
  | {
      readonly kind: 'error'
      readonly result: Exclude<CallbackResult, 'complete'>
    }
  | {
      readonly kind: 'deletion'
      readonly proof:
        | { readonly intent: string; readonly code: string }
        | undefined
    }

const deletionIntentField = 'deletion_intent'

const callbackFields = [
  'error',
  'error_code',
  'error_description',
  'sb_flow_id',
  'access_token',
  'refresh_token',
  'provider_token',
  'provider_refresh_token',
  'token_type',
  'expires_in',
  'expires_at',
] as const

export function takeAuthCallback(): AuthCallback | undefined {
  const url = new URL(window.location.href)
  const query = url.searchParams
  const fragment = new URLSearchParams(url.hash.slice(1))
  const isDeletion =
    query.has(deletionIntentField) || fragment.has(deletionIntentField)
  const hasOtherAuthQueryFields = callbackFields.some((field) =>
    query.has(field),
  )
  const hasFragment =
    fragment.has('code') ||
    fragment.has(deletionIntentField) ||
    callbackFields.some((field) => fragment.has(field))

  if (
    !isDeletion &&
    !query.has('code') &&
    !hasOtherAuthQueryFields &&
    !hasFragment
  )
    return undefined

  const codes = query.getAll('code')
  const intents = query.getAll(deletionIntentField)
  const [code] = codes
  const [intent] = intents
  const expired =
    query.get('error_code') === 'otp_expired' ||
    fragment.get('error_code') === 'otp_expired'
  const denied =
    query.get('error') === 'access_denied' ||
    fragment.get('error') === 'access_denied'
  const validCode =
    code && codes.length === 1 && !hasFragment && !hasOtherAuthQueryFields

  query.delete(deletionIntentField)
  query.delete('code')
  for (const field of callbackFields) query.delete(field)
  if (hasFragment) url.hash = ''
  window.history.replaceState(window.history.state, '', url)

  if (isDeletion && intent && intents.length === 1 && validCode)
    return { kind: 'deletion', proof: { intent, code } }

  if (isDeletion) return { kind: 'deletion', proof: undefined }

  if (expired) return { kind: 'error', result: 'link-expired' }
  if (denied) return { kind: 'error', result: 'cancelled' }

  return validCode
    ? { kind: 'code', code }
    : { kind: 'error', result: 'failed' }
}
