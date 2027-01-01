import {
  vocabularyLibraryPath,
  vocabularyLibrarySearchKeys,
  vocabularySearchPath,
  vocabularySurahsPath,
} from '../../quran-vocabulary-tracker/paths'

const base = import.meta.env.BASE_URL
const recitations = `${base}recitation-library/`
export const plannerPath = `${base}hifz-revision-planner/`
const signInReturnKey = 'prototype-sign-in-return'
const readerParams = new Map<string, readonly string[]>([
  [recitations, ['ref']],
  [plannerPath, ['question']],
  [`${base}quran-translation-grammar/`, []],
  [vocabularyLibraryPath, vocabularyLibrarySearchKeys],
  [vocabularySearchPath, ['q', 'language', 'page']],
  [
    `${base}quran-vocabulary-tracker/`,
    ['page', 'view', 'word', 'origin', 'layout', 'ayah', 'start'],
  ],
  [`${base}mushaf-reader/`, ['page']],
  [`${base}digitalkhatt/`, ['page']],
  [`${base}quran-com-content-explorer/`, ['page']],
  [`${base}qul-resource-browser/`, ['page']],
  [`${base}quran-questions-recall/`, ['page', 'question', 'view']],
])
const prototypePaths = new Set(
  [
    'privacy',
    'tilawa-lab',
    'recitation-trial',
    'hifdh-companion',
    'quran-word-root-coverage',
    'terms',
  ].map((route) => `${base}${route}/`),
)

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

  const destination = new URL(location)
  destination.searchParams.delete('source')
  const params = new URLSearchParams({
    returnTo: pathname + destination.search,
  })

  return `${base}${route}/?${params}`
}

function getPublicDestination(target: string | null) {
  if (!target) return undefined

  const [path] = target.split(/[?#]/, 1)
  if (!path) return undefined
  if (path === vocabularySurahsPath)
    return { href: path, label: 'Return to page' }

  const allowed = readerParams.get(path)

  if (!allowed && prototypePaths.has(path))
    return { href: path, label: 'Return to page' }
  if (!allowed) return undefined

  const url = new URL(target, window.location.origin)
  const params = new URLSearchParams(
    [...url.searchParams].filter(([key]) => allowed.includes(key)),
  )

  const href = params.size > 0 ? `${path}?${params}` : path

  if (path === recitations) return { href, label: 'Return to recitations' }
  if (path === plannerPath) return { href, label: 'Return to page' }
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
