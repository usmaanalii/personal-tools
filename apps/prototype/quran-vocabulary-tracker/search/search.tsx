import { vocabularyTypeClassName } from '../vocabulary-type'
import { PrototypePageMenu } from '../../src/app/prototype-layout'
import { SearchPanel } from '@prototype/src/features/quran/search/search-panel'
import { getLibraryOrigin } from '../library/library-origin'
import { useReadingEdition } from '../../src/app/reading-settings'
import { vocabularyReaderPath } from '../paths'
import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react'
import { useChapters } from '@prototype/src/features/quran/use-chapters'
import { ChapterRequestStatus } from '@prototype/src/components/chapter-browser'
import { SearchPageQuerySchema } from '@scratch-pages/api-contracts/quran-search'
import { AccountLink } from '@scratch-pages/ui'
import { prototypeShellClassName } from '../../src/app/prototype-shell'
import { getAayahRangeError } from './aayah-reference'
import { ReaderAlert } from '../reader-alert'

export function SearchPage({
  heading,
  children,
}: {
  readonly heading?: Ref<HTMLHeadingElement>
  readonly children: ReactNode
}) {
  return (
    <main
      className={`${prototypeShellClassName} ${vocabularyTypeClassName} mx-auto min-h-dvh max-w-2xl bg-ui-background px-4 py-8 text-ui-foreground sm:px-6`}
    >
      <div className="flex items-center justify-between gap-2">
        <AccountLink href={vocabularyReaderPath} variant="outline">
          Back to reader
        </AccountLink>

        <PrototypePageMenu />
      </div>

      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-6 mb-4 font-ui-heading text-3xl font-bold"
      >
        Search Quran
      </h1>

      {children}
    </main>
  )
}

export default function VocabularySearch() {
  const edition = useReadingEdition()

  function getVerseHref(chapter: number, verse: number) {
    const ayah = `${chapter}:${verse}`
    const { page } = getLibraryOrigin(`${ayah}:1`, edition)

    return `${vocabularyReaderPath}?${new URLSearchParams({ page: String(page), ayah })}`
  }

  const heading = useRef<HTMLHeadingElement>(null)
  const [locationSearch, setLocationSearch] = useState(window.location.search)
  const [historyRevision, setHistoryRevision] = useState(0)
  useEffect(() => {
    const restoreSearch = () => {
      setReference(undefined)
      setLocationSearch(window.location.search)
      setHistoryRevision((revision) => revision + 1)
    }
    window.addEventListener('popstate', restoreSearch)
    return () => window.removeEventListener('popstate', restoreSearch)
  }, [])
  const params = new URLSearchParams(locationSearch)
  const parsed = SearchPageQuerySchema.safeParse({
    query: params.get('q'),
    language: params.get('language'),
    cursor: params.get('page') ?? undefined,
  })
  const initialSearch = parsed.success
    ? {
        query: parsed.data.query,
        language: parsed.data.language,
        page: parsed.data.cursor ?? null,
      }
    : undefined
  const { state, retry } = useChapters()
  const [reference, setReference] = useState<{
    chapter: number
    verse: number
  }>()
  const selectedChapter =
    state.status === 'ready'
      ? state.chapters.find((item) => item.id === reference?.chapter)
      : undefined
  const referenceError =
    reference &&
    state.status === 'ready' &&
    (!selectedChapter ||
      reference.verse < 1 ||
      reference.verse > selectedChapter.verses)
      ? getAayahRangeError(reference.chapter, state.chapters)
      : undefined
  return (
    <SearchPage heading={heading}>
      {state.status === 'error' && (
        <ChapterRequestStatus
          message={state.message}
          failed
          onRetry={() => {
            heading.current?.focus()
            retry()
          }}
        />
      )}

      {reference && state.status === 'loading' && (
        <ChapterRequestStatus message="Loading chapters…" />
      )}

      <SearchPanel
        key={historyRevision}
        queryDirection="auto"
        ErrorMessage={ReaderAlert}
        getResultPage={(chapter, verse) =>
          getLibraryOrigin(`${chapter}:${verse}:1`, edition).page
        }
        referenceError={referenceError}
        onOpenVerse={(chapter, verse) => setReference({ chapter, verse })}
        getVerseHref={(chapter, verse) => {
          if (state.status !== 'ready') return undefined
          const selected = state.chapters.find((item) => item.id === chapter)
          if (!selected || verse < 1 || verse > selected.verses)
            return undefined
          return getVerseHref(chapter, verse)
        }}
        initialSearch={initialSearch}
        onSearch={(input) => {
          const params = new URLSearchParams({
            q: input.query,
            language: input.language,
          })
          if (input.page) params.set('page', input.page)
          window.history.pushState({}, '', `?${params}`)
        }}
        onEdit={() => setReference(undefined)}
        onReset={() =>
          window.history.pushState({}, '', window.location.pathname)
        }
      />

      {reference &&
        selectedChapter &&
        reference.verse > 0 &&
        reference.verse <= selectedChapter.verses && (
          <AccountLink href={getVerseHref(reference.chapter, reference.verse)}>
            Open {reference.chapter}:{reference.verse} in the reader
          </AccountLink>
        )}
    </SearchPage>
  )
}
