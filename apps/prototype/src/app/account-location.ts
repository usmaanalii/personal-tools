import {
  vocabularyLibraryPath,
  vocabularyLibrarySearchKeys,
  vocabularySearchPath,
  vocabularySurahsPath,
} from '../../quran-vocabulary/paths'
import { showQuranComMushafPreview } from './quran-com-mushaf-preview'

const base = import.meta.env.BASE_URL
const signInReturnKey = 'prototype-sign-in-return'
const mushafParams = ['page', 'source']
const readerParams = new Map<string, readonly string[]>([
  [`${base}quran/`, []],
  [vocabularyLibraryPath, vocabularyLibrarySearchKeys],
  [vocabularySearchPath, ['q', 'language', 'page']],
  [
    `${base}quran-vocabulary/`,
    ['page', 'view', 'word', 'origin', 'layout', 'ayah'],
  ],
  [`${base}mushaf/`, mushafParams],
  [`${base}study-library/`, ['page', 'question', 'view']],
])
const prototypePaths = new Set(
  [
    'mushaf-interaction',
    'privacy',
    'quran-data-coverage',
    'quran-hifz',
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
  return getAccountHref('sign-in', location)
}

export function getProfileHref(location: URL) {
  return getAccountHref('profile', location)
}

function getAccountHref(route: 'sign-in' | 'profile', location: URL) {
  const pathname = getPrototypePathname(location.pathname)
  if (pathname === base) return `${base}${route}/`

  const params = new URLSearchParams({ returnTo: pathname + location.search })

  return `${base}${route}/?${params}`
}

function getPublicDestination(target: string | null) {
  if (!target) return undefined

  const [path] = target.split(/[?#]/, 1)
  if (!path) return undefined
  if (path === vocabularySurahsPath)
    return { href: path, label: 'Return to page' }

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

  const href = params.size > 0 ? `${path}?${params}` : path

  if (path === vocabularySearchPath) return { href, label: 'Return to search' }
  if (path === vocabularyLibraryPath)
    return { href, label: 'Return to learned vocabulary' }

  return { href, label: 'Return to reader' }
}

export function getAccountReturn(search: string) {
  return getPublicDestination(new URLSearchParams(search).get('returnTo'))
}

function getSignInDestination(target: string | null) {
  const profilePath = `${base}profile/`
  if (target?.split(/[?#]/, 1)[0] !== profilePath)
    return getPublicDestination(target)?.href

  const profileReturn = getAccountReturn(
    new URL(target, window.location.origin).search,
  )

  return profileReturn
    ? `${profilePath}?${new URLSearchParams({ returnTo: profileReturn.href })}`
    : profilePath
}

export function getSignInReturn(search: string) {
  return getSignInDestination(new URLSearchParams(search).get('returnTo'))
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

    return destination === base ? base : getSignInDestination(destination)
  } catch {
    return undefined
  }
}
