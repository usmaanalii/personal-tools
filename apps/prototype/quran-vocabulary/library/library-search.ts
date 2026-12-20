import { vocabularyLibrarySearchKeys } from '../paths'
import { useEffect, useState } from 'react'
import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { surahNames } from '../../src/features/mushaf/surah-names'
import { getGrammarType, type GrammarType } from './library-grammar'

export const maxQueryLength = 120
export const maxRootLength = 12
const arabicRoot = /^(?:(?=\p{Script_Extensions=Arabic})\p{L}){1,12}$/u

export function getRootFilter(value: string) {
  const root = getSearchArabic(value.trim())

  return arabicRoot.test(root) ? root : ''
}

function getSearchArabic(value: string) {
  return value.normalize('NFC').replace(/\p{M}/gu, '')
}

export function getOriginSurah(entry: VocabularyLibraryEntry) {
  return Number(entry.occurrence.split(':', 1)[0])
}

const arabicCollator = new Intl.Collator('ar', { sensitivity: 'base' })

type LibrarySearch = {
  query: string
  sort: 'recent' | 'oldest' | 'arabic'
  group?: 'surah' | 'root'
  grammar?: GrammarType
  root: string
  surah?: number
}

function getSearch(params: URLSearchParams): LibrarySearch {
  const sort = params.get('sort')
  const surah = Number(params.get('surah'))
  const group = params.get('group')

  return {
    query: params.get('q')?.slice(0, maxQueryLength) ?? '',
    sort: sort === 'oldest' || sort === 'arabic' ? sort : 'recent',
    group: group === 'surah' || group === 'root' ? group : undefined,
    grammar: getGrammarType(params.get('grammar')),
    root: getRootFilter(params.get('root') ?? ''),
    surah:
      Number.isInteger(surah) && surah >= 1 && surah <= surahNames.length
        ? surah
        : undefined,
  }
}

export function getSearchResults(
  entries: readonly VocabularyLibraryEntry[],
  { query, sort, surah }: LibrarySearch,
) {
  const arabic = getSearchArabic(query.trim())
  const english = query.trim().toLowerCase()
  const order = sort === 'oldest' ? 1 : -1

  return entries
    .filter((entry) => !surah || getOriginSurah(entry) === surah)
    .filter(
      (entry) =>
        !english ||
        (arabic && getSearchArabic(entry.identityKey).includes(arabic)) ||
        entry.meaning?.toLowerCase().includes(english),
    )
    .sort((first, second) => {
      if (sort === 'arabic')
        return arabicCollator.compare(first.identityKey, second.identityKey)

      return (
        order * (Date.parse(first.learnedAt) - Date.parse(second.learnedAt))
      )
    })
}

export function useLibrarySearch() {
  const [search, setSearch] = useState(() =>
    getSearch(new URLSearchParams(window.location.search)),
  )

  useEffect(() => {
    const restore = () =>
      setSearch(getSearch(new URLSearchParams(window.location.search)))
    window.addEventListener('popstate', restore)

    return () => window.removeEventListener('popstate', restore)
  }, [])

  function updateSearch(next: LibrarySearch) {
    const url = new URL(window.location.href)
    const params = url.searchParams
    vocabularyLibrarySearchKeys.forEach((key) => {
      params.delete(key)
    })

    if (next.query) params.set('q', next.query.slice(0, maxQueryLength))
    if (next.sort !== 'recent') params.set('sort', next.sort)
    if (next.surah) params.set('surah', String(next.surah))
    if (next.group) params.set('group', next.group)
    if (next.grammar) params.set('grammar', next.grammar)
    const root = getRootFilter(next.root)
    if (root) params.set('root', root)

    window.history.replaceState(window.history.state, '', url)
    setSearch({ ...getSearch(params), root: next.root })
  }

  return {
    search,
    updateSearch,
    clearSearch: () => updateSearch(getSearch(new URLSearchParams())),
  }
}
