import { showQuranComMushafPreview } from './quran-com-mushaf-preview'

const base = import.meta.env.BASE_URL
const signInReturnKey = 'prototype-sign-in-return'
const mushafParams = ['page', 'source']
const readerParams = new Map<string, readonly string[]>([
  [`${base}quran/`, []],
  [`${base}quran-vocabulary/`, ['page', 'view', 'word']],
  [`${base}mushaf/`, mushafParams],
])
const prototypePaths = new Set(
  [
    'mushaf-interaction',
    'privacy',
    'quran-data-coverage',
    'quran-word-availability',
    'supabase',
    'terms',
  ].map((route) => `${base}${route}/`),
)

if (showQuranComMushafPreview)
  readerParams.set(`${base}quran-com-mushaf/`, mushafParams)

export function getPrototypePathname(pathname: string) {
  return pathname.replace(/\/index\.html$/, '/')
}

export function getSignInHref(location: URL) {
  const pathname = getPrototypePathname(location.pathname)
  if (pathname === base) return `${base}sign-in/`

  const params = new URLSearchParams({ returnTo: pathname + location.search })

  return `${base}sign-in/?${params}`
}

function getAccountDestination(target: string | null) {
  if (!target) return undefined

  const [path] = target.split(/[?#]/, 1)
  if (!path) return undefined

  const allowed = readerParams.get(path)
  if (!allowed) {
    return prototypePaths.has(path)
      ? { href: path, label: 'Return to page' }
      : undefined
  }

  const url = new URL(target, window.location.origin)
  const params = new URLSearchParams(
    [...url.searchParams].filter(([key]) => allowed.includes(key)),
  )

  return {
    href: params.size > 0 ? `${path}?${params}` : path,
    label: 'Return to reader',
  }
}

export function getAccountReturn(search: string) {
  return getAccountDestination(new URLSearchParams(search).get('returnTo'))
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

    return destination === base
      ? base
      : getAccountDestination(destination)?.href
  } catch {
    return undefined
  }
}
