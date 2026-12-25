import { vocabularyLibrarySearchKeys } from '../paths'
import { useEffect, useState } from 'react'
import {
  VocabularyLibraryGrammarSchema,
  VocabularyLibraryGrammarMatchingSourceSchema,
  vocabularyLibraryQueryLength as maxQueryLength,
  vocabularyLibraryRootLength as maxRootLength,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { surahNames } from '../../src/features/mushaf/surah-names'

const arabicRoot = /^(?:(?=\p{Script_Extensions=Arabic})\p{L})+$/u

export function getRootFilter(value: string) {
  const root = getSearchArabic(value.trim())

  return root.length <= maxRootLength && arabicRoot.test(root) ? root : ''
}

function getSearchArabic(value: string) {
  return value.normalize('NFC').replace(/\p{M}/gu, '')
}

type LibrarySearch = {
  query: string
  sort: 'recent' | 'oldest' | 'arabic'
  group: 'surah' | 'root' | undefined
  grammar: ReturnType<typeof getGrammarType>
  grammarMatchingSource: ReturnType<typeof getGrammarMatchingSource>
  root: string
  surah: number | undefined
}

export function getGrammarType(value: string | null) {
  return VocabularyLibraryGrammarSchema.safeParse(value).data
}

export function getGrammarMatchingSource(value: string | null) {
  return (
    VocabularyLibraryGrammarMatchingSourceSchema.safeParse(value).data ??
    'quran-com'
  )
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
    grammarMatchingSource: getGrammarMatchingSource(params.get('matching')),
    root: getRootFilter(params.get('root') ?? ''),
    surah:
      Number.isInteger(surah) && surah >= 1 && surah <= surahNames.length
        ? surah
        : undefined,
  }
}

export function getLibraryQuery(search: LibrarySearch) {
  const params = new URLSearchParams({ sort: search.sort })
  const root = getRootFilter(search.root)
  const query = search.query.trim()

  if (query) params.set('q', query)
  if (search.surah) params.set('chapter', String(search.surah))
  if (search.grammar) params.set('grammar', search.grammar)
  if (search.grammarMatchingSource === 'qul')
    params.set('matching', search.grammarMatchingSource)
  if (root) params.set('root', root)
  if (search.group)
    params.set('group', search.group === 'surah' ? 'chapter' : search.group)

  return params.toString()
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
    if (next.grammarMatchingSource === 'qul')
      params.set('matching', next.grammarMatchingSource)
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
