import { useEffect, useState, type ComponentProps } from 'react'
import type {
  SearchRequest,
  SearchResult,
} from '@scratch-pages/api-contracts/quran-search'
import { SearchResults } from '@prototype/src/features/quran/search/search-results'
import type { getSearchResults } from '@prototype/src/features/quran/quran-api'
import { Icon, Skeleton } from '@scratch-pages/ui'
import { arabicFontClassName } from '@prototype/src/features/quran/arabic-presentation'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'

type Results = ComponentProps<typeof SearchResults>

function getSearchWord(word: string) {
  return normalizePassageText(word)
    .replace(/[\u06e5\u06e6]/gu, '')
    .replace(/^\p{P}+|\p{P}+$/gu, '')
}

function getWords(text: string) {
  // The Reader sometimes separates a Quranic pause mark from its word.
  return [...text.matchAll(/\S+(?:\s+\p{M}+(?=\s|$))*/gu)]
}

function getArabicThroneWord(arabic: string) {
  return getWords(arabic)
    .map(([word]) => getSearchWord(word))
    .find((word) => /^(?:كرسيه|العرش|ب?عرش(?:ها?|ك)?)$/u.test(word))
}

function getVisibleResults(state: Results['state'], term: string) {
  if (state.status !== 'ready' || term !== 'kursi') return state

  const results = state.results.filter(({ arabic }) =>
    getArabicThroneWord(arabic),
  )

  if (results.length === state.results.length) return state

  return { ...state, results, matchingAyahs: undefined }
}

function getThronePhrase(translation: string) {
  if (/\bkursi\b/iu.test(translation)) return 'kursi'
  if (/\bhis\s+throne\b/iu.test(translation)) return 'his throne'

  return 'throne'
}

function renderExcerpt(
  text: string,
  query: string,
  [range]: NonNullable<SearchResult['arabicMatches']> = [],
) {
  const tokens = getWords(text)
  const words = tokens.map((token) => token[0])
  const phrase = range ? text.slice(range.start, range.end) : query
  const terms = getWords(phrase).map((token) => getSearchWord(token[0]))
  const normalized = words.map(getSearchWord)
  const index = range
    ? tokens.findIndex((token) => token.index === range.start)
    : words.findIndex((_, start) =>
        terms.every(
          (term, offset) => term && normalized[start + offset] === term,
        ),
      )

  if (index < 0 && words.length <= 6) return text
  if (index < 0) return `${words.slice(0, 6).join(' ')}\u00a0…`

  const opening = words.slice(0, 2)
  const contextStart = index - 2
  const skipMiddle = contextStart > opening.length
  const end = index + terms.length
  const before = words.slice(skipMiddle ? contextStart : 0, index)
  const after = words.slice(end, end + 3)

  return (
    <>
      {skipMiddle && `${opening.join(' ')}\u00a0… `}

      {before.length > 0 && `${before.join(' ')} `}

      <mark className="rounded-sm bg-[#502256]/15 font-semibold text-inherit">
        {words.slice(index, end).join(' ')}
      </mark>

      {after.length > 0 && ` ${after.join(' ')}`}

      {end + after.length < words.length && '\u00a0…'}
    </>
  )
}

function WordResultsSkeleton() {
  return (
    <div aria-hidden="true">
      {[1, 2, 3].map((index) => (
        <div
          key={index}
          className="space-y-3 border-0 border-b border-solid border-[#482050]/15 py-4"
        >
          <Skeleton className="h-4 w-1/3 bg-[#502256]/15!" />

          <Skeleton className="ms-auto h-6 w-5/6 bg-[#502256]/15!" />

          <Skeleton className="h-4 w-3/4 bg-[#502256]/10!" />

          <Skeleton className="h-3 w-2/5 bg-[#502256]/10!" />
        </div>
      ))}
    </div>
  )
}

export function WordResults({
  query,
  onSelect,
  getResults,
}: {
  readonly getResults: typeof getSearchResults
  readonly query: string
  readonly onSelect: Results['onSelect']
}) {
  const [request, setRequest] = useState<SearchRequest>({
    query,
    language: /\p{Script=Arabic}/u.test(query) ? 'arabic' : 'english',
    page: null,
  })
  const [state, setState] = useState<Results['state']>({ status: 'loading' })
  const term = getSearchWord(query)

  function search(page: string | null) {
    setState({ status: 'loading' })
    setRequest({ ...request, page })
  }

  useEffect(() => {
    const controller = new AbortController()

    getResults(request, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return

        setState(result.status === 'ready' ? result : { status: 'error' })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      })

    return () => controller.abort()
  }, [request, getResults])

  function renderResult(result: SearchResult) {
    // The Reader can match “kursi” without returning a range in either language.
    const throne =
      term === 'kursi' || term === 'his throne' || term === 'throne'
    const arabicWord = throne ? getArabicThroneWord(result.arabic) : undefined
    const translationQuery = throne
      ? getThronePhrase(result.translation)
      : query

    return (
      <button
        type="button"
        className="block w-full border-0 border-b border-solid border-[#482050]/15 bg-transparent px-0 pb-4 text-left text-inherit"
        onClick={(event) =>
          onSelect(result.chapter, result.verse, event.currentTarget)
        }
      >
        <span className="flex items-center justify-between gap-2 font-semibold">
          <span>
            {result.chapterName} {result.chapter}:{result.verse}
          </span>

          <Icon name="next" />
        </span>{' '}
        <span
          className={`${arabicFontClassName} my-1 line-clamp-2 wrap-anywhere text-balance text-right text-2xl leading-loose`}
          lang="ar"
          dir="rtl"
          translate="no"
        >
          {renderExcerpt(
            result.arabic,
            arabicWord ?? query,
            result.arabicMatches,
          )}
        </span>{' '}
        <span className="line-clamp-2 wrap-anywhere text-pretty leading-normal">
          {renderExcerpt(result.translation, translationQuery)}
        </span>{' '}
        <span className="mt-1 block text-sm text-[#502256]">
          {result.translationName}
        </span>
      </button>
    )
  }

  return (
    <SearchResults
      renderResult={renderResult}
      loadingPlaceholder={<WordResultsSkeleton />}
      state={getVisibleResults(state, term)}
      onSelect={onSelect}
      onNextPage={search}
      onRetry={() => search(request.page)}
    />
  )
}
