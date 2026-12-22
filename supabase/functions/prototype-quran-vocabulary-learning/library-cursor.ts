import { VocabularyArabicKeySchema } from '../../../packages/api-contracts/src/quran-vocabulary.ts'

export async function encodeLibraryCursor(
  ownerId: string,
  limit: number,
  key: string,
) {
  const input = new TextEncoder().encode(
    JSON.stringify(['learned-words-v1', ownerId, limit, key]),
  )
  const binding = new Uint8Array(await crypto.subtle.digest('SHA-256', input))

  return `${encodeURIComponent(key)}.${Array.from(binding, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export async function decodeLibraryCursor(
  ownerId: string,
  limit: number,
  cursor: string,
) {
  const separator = cursor.indexOf('.')

  if (separator < 1) return undefined

  let key: string

  try {
    key = decodeURIComponent(cursor.slice(0, separator))
  } catch {
    return undefined
  }

  if (!VocabularyArabicKeySchema.safeParse(key).success) return undefined

  return cursor === (await encodeLibraryCursor(ownerId, limit, key))
    ? key
    : undefined
}
