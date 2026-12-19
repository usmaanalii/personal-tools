import { showQuranComMushafPreview } from './quran-com-mushaf-preview'

const base = import.meta.env.BASE_URL
const signInReturnKey = 'prototype-sign-in-return'
const mushafParams = ['page', 'source']
const readerParams = new Map<string, readonly string[]>([
  [`${base}quran/`, []],
  [`${base}quran-vocabulary/`, ['page', 'view', 'word']],
  [`${base}mushaf/`, mushafParams],
])

if (showQuranComMushafPreview)
  readerParams.set(`${base}quran-com-mushaf/`, mushafParams)

export function getSignInHref({ pathname, search }: URL) {
  const params = new URLSearchParams({ returnTo: pathname + search })

  return `${base}sign-in/?${params}`
}

function getReaderDestination(target: string | null) {
  if (!target) return undefined

  const [path] = target.split(/[?#]/, 1)
  const allowed = path && readerParams.get(path)

  if (!allowed) return undefined

  const url = new URL(target, window.location.origin)
  const params = new URLSearchParams(
    [...url.searchParams].filter(([key]) => allowed.includes(key)),
  )

  return params.size > 0 ? `${path}?${params}` : path
}

export function getReaderReturn(search: string) {
  return getReaderDestination(new URLSearchParams(search).get('returnTo'))
}

export function rememberSignInReturn(destination: string | undefined) {
  try {
    sessionStorage.removeItem(signInReturnKey)
    if (destination) sessionStorage.setItem(signInReturnKey, destination)
  } catch {
    // Sign-in can still finish on the Quran callback page without storage.
  }
}

export function takeSignInReturn() {
  try {
    const destination = sessionStorage.getItem(signInReturnKey)
    sessionStorage.removeItem(signInReturnKey)

    return destination === base ? base : getReaderDestination(destination)
  } catch {
    return undefined
  }
}
