import { LibraryResults } from './library-results'
import { LibraryReview } from '../review/library-review'
import {
  infiniteQueryOptions,
  keepPreviousData,
  useInfiniteQuery,
} from '@tanstack/react-query'
import { useAccountQueryClient } from '../../src/app/use-account-query-client'
import {
  LibraryFeedback,
  LibraryGuest,
  LibraryLoadFailure,
  LibraryPagination,
} from './library-feedback'
import { LibraryLayout } from './library-layout'
import type {
  VocabularyLibraryEntry,
  VocabularyLibrarySearchPage as LibraryPage,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { getSupabaseConfig } from '../../src/app/supabase-config'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReaderAuth } from '../../src/app/reader-account'
import {
  createLearningClient,
  VocabularyLibraryCursorError,
  VocabularyRemovalChangedError,
} from '../learning-client'
import { getSignInHref } from '../../src/app/account-location'
import { usePrototypeSession } from '../../src/app/prototype-layout'
import { prototypeShellClassName } from '../../src/app/prototype-shell'
import { getLibraryQuery, useLibrarySearch } from './library-search'

type Removal = {
  readonly entry: VocabularyLibraryEntry
  readonly removalId: string
}

type GetAccessToken = NonNullable<ReaderAuth['getAccountAccessToken']>

const initialCursors: readonly NonNullable<LibraryPage['nextCursor']>[] = []

function getLibraryResults({
  pages,
}: {
  readonly pages: readonly LibraryPage[]
}) {
  const last = pages.at(-1)
  if (!last) return undefined

  const entries = new Map<string, LibraryPage['items'][number]>()

  for (const page of pages) {
    for (const entry of page.items) {
      const key = JSON.stringify([entry.identityKey, entry.group?.key])
      if (!entries.has(key)) entries.set(key, entry)
    }
  }

  return { ...last, items: [...entries.values()] }
}

export default function VocabularyLibrary({
  getAccessToken,
}: {
  readonly getAccessToken: ReaderAuth['getAccountAccessToken']
}) {
  const session = usePrototypeSession()
  const enabled = import.meta.env.VITE_QURAN_VOCABULARY_LEARNING === 'true'
  const location = new URL(window.location.href)

  return (
    <div className={prototypeShellClassName}>
      <LibraryLayout>
        {enabled && !session && <p role="status">Loading learned words…</p>}

        {enabled && session?.status === 'authenticated' && getAccessToken && (
          <AccountLibrary
            key={session.identity.id}
            accountId={session.identity.id}
            getAccessToken={getAccessToken}
          />
        )}

        {!enabled && <p>Vocabulary learning is currently unavailable.</p>}

        {enabled && session?.status === 'guest' && (
          <LibraryGuest signInHref={getSignInHref(location)} />
        )}
      </LibraryLayout>
    </div>
  )
}

function AccountLibrary({
  accountId,
  getAccessToken,
}: {
  readonly accountId: string
  readonly getAccessToken: GetAccessToken
}) {
  const client = useMemo(
    () =>
      createLearningClient(getSupabaseConfig(), () =>
        getAccessToken(accountId),
      ),
    [accountId, getAccessToken],
  )
  const entriesRegion = useRef<HTMLDivElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const focusAfterSave = useRef<string | 'undo' | undefined>(undefined)
  const focusAfterLoad = useRef<LibraryPage['items'][number]>(undefined)
  const inFlight = useRef(false)
  const queryClient = useAccountQueryClient()
  const [pending, setPending] = useState(false)
  const [removal, setRemoval] = useState<Removal>()
  const [changeStatus, setChangeStatus] = useState('')
  const [changeError, setChangeError] = useState('')
  const searchControls = useLibrarySearch()
  const query = getLibraryQuery(searchControls.search)
  const libraryKey = ['learned-words', accountId]
  const library = infiniteQueryOptions({
    queryKey: [...libraryKey, query],
    initialPageParam: initialCursors,
    queryFn: async ({ signal, pageParam: cursors }) => {
      const result = await client.getLibraryPage(
        { ...query, cursor: cursors.at(-1) },
        signal,
      )

      if (result.nextCursor && cursors.includes(result.nextCursor))
        throw new Error('The library returned a repeated cursor.')

      return result
    },
    getNextPageParam: (page, _pages, cursors) =>
      page.nextCursor ? [...cursors, page.nextCursor] : undefined,
    placeholderData: keepPreviousData,
    select: getLibraryResults,
  })
  const {
    data: page,
    isPlaceholderData,
    isFetchingNextPage: loadingMore,
    isFetchNextPageError: continuationFailed,
    isError,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery(library, queryClient)
  const retrievalFailed = isError && !continuationFailed
  const activePage = isPlaceholderData ? undefined : page

  async function loadMore(button: HTMLButtonElement) {
    if (!activePage?.nextCursor || loadingMore || inFlight.current) return

    const next = await fetchNextPage()

    const expired = next.error instanceof VocabularyLibraryCursorError

    if (expired && button === document.activeElement)
      entriesRegion.current?.focus()

    if (expired) {
      void queryClient.resetQueries({ queryKey: library.queryKey, exact: true })
      return
    }

    if (!next.isSuccess || button !== document.activeElement) return

    focusAfterLoad.current = next.data?.items[activePage.items.length]
    if (!focusAfterLoad.current && !next.hasNextPage)
      focusAfterSave.current = 'search'
  }

  useEffect(() => {
    const refreshOnReturn = (event: PageTransitionEvent) => {
      if (event.persisted && !inFlight.current) void refetch()
    }
    window.addEventListener('pageshow', refreshOnReturn)

    return () => window.removeEventListener('pageshow', refreshOnReturn)
  }, [refetch])

  useEffect(() => {
    const destination = focusAfterSave.current
    const newEntry = focusAfterLoad.current

    if (!activePage || (!destination && !newEntry)) return

    focusAfterSave.current = undefined
    focusAfterLoad.current = undefined

    if (
      destination &&
      destination !== 'search' &&
      document.activeElement !== document.body
    )
      return

    const newOrigin =
      newEntry &&
      Array.from(
        entriesRegion.current?.querySelectorAll<HTMLAnchorElement>(
          '[data-learned-origin]',
        ) ?? [],
      ).find(
        ({ dataset }) =>
          dataset['learnedOrigin'] === newEntry.occurrence &&
          dataset['learnedGroup'] === newEntry.group?.key,
      )
    const target =
      destination === 'undo'
        ? undoButton.current
        : entriesRegion.current?.querySelector<HTMLButtonElement>(
            `button[data-learned-occurrence="${destination}"]`,
          )

    const focusTarget =
      newOrigin ??
      target ??
      entriesRegion.current?.querySelector('input[type="search"]') ??
      entriesRegion.current
    focusTarget?.focus()
  }, [activePage])

  async function saveLibraryChange(save: () => Promise<void>) {
    if (inFlight.current) return

    inFlight.current = true
    setPending(true)
    setChangeError('')

    try {
      await save()
      void refetch()
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  function remove(entry: VocabularyLibraryEntry, button: HTMLButtonElement) {
    void saveLibraryChange(async () => {
      const { removalId } = await client.remove(entry.occurrence)
      await queryClient.cancelQueries({ queryKey: libraryKey })

      if (document.activeElement === button) focusAfterSave.current = 'undo'

      setRemoval(removalId ? { entry, removalId } : undefined)
      queryClient.setQueryData(library.queryKey, (current) => {
        if (!current) return

        const results = getLibraryResults(current)
        if (!results) return

        return {
          pageParams: [initialCursors],
          pages: [
            {
              ...results,
              items: results.items.filter(
                (item) => item.identityKey !== entry.identityKey,
              ),
              totalLearned: Math.max(0, results.totalLearned - 1),
              nextCursor: null,
            },
          ],
        }
      })
      setChangeStatus('Removed from known words.')
    }).catch(() => setChangeError('Could not remove this word. Try again.'))
  }

  function undo() {
    if (!removal) return

    void saveLibraryChange(async () => {
      const { entry, removalId } = removal
      const restored = await client.undo(entry.occurrence, removalId)
      await queryClient.cancelQueries({ queryKey: libraryKey })

      if (document.activeElement === undoButton.current)
        focusAfterSave.current = restored.occurrence

      setRemoval(undefined)
      setChangeStatus('Restored to known words.')
    }).catch(async (error: unknown) => {
      if (!(error instanceof VocabularyRemovalChangedError)) {
        setChangeError('Could not undo this removal. Try again.')
        return
      }

      await queryClient.cancelQueries({ queryKey: libraryKey })

      if (document.activeElement === undoButton.current)
        entriesRegion.current?.focus()

      setRemoval(undefined)
      setChangeStatus('')
      setChangeError('A newer change superseded this removal.')
      void refetch()
    })
  }

  return (
    <div ref={entriesRegion} tabIndex={-1} className="grid w-full gap-4">
      {retrievalFailed && (
        <LibraryLoadFailure
          onRetry={() => {
            entriesRegion.current?.focus()
            void refetch()
          }}
          onUseAlternate={
            !page && searchControls.search.grammarMatchingSource === 'qul'
              ? () => {
                  entriesRegion.current?.focus()
                  searchControls.updateSearch({
                    ...searchControls.search,
                    grammarMatchingSource: 'quran-com',
                  })
                }
              : undefined
          }
        />
      )}

      <LibraryReview client={client.review}>
        <LibraryResults
          page={page}
          items={activePage?.items}
          loading={!activePage && !retrievalFailed}
          searchControls={searchControls}
          pending={pending}
          onRemove={remove}
        >
          <LibraryFeedback
            status={changeStatus}
            error={changeError}
            pending={pending}
            onUndo={removal ? undo : undefined}
            undoRef={undoButton}
          />
        </LibraryResults>
      </LibraryReview>

      {activePage?.nextCursor && (
        <LibraryPagination
          loading={loadingMore}
          failed={continuationFailed}
          saving={pending}
          onLoadMore={(button) => void loadMore(button)}
        />
      )}
    </div>
  )
}
