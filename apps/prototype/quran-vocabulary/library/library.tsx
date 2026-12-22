import { LibraryResults } from './library-results'
import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReaderAuth } from '../../src/app/reader-account'
import {
  createLearningClient,
  VocabularyLibraryCursorError,
  VocabularyRemovalChangedError,
} from '../learning-client'
import { AccountLink, Button } from '@scratch-pages/ui'
import { getSignInHref } from '../../src/app/account-location'
import { usePrototypeSession } from '../../src/app/prototype-layout'
import { prototypeShellClassName } from '../../src/app/prototype-shell'
import { vocabularyReaderPath } from '../paths'
import { getLibraryQuery, useLibrarySearch } from './library-search'

type Removal = {
  readonly entry: VocabularyLibraryEntry
  readonly removalId: string
}

type GetAccessToken = NonNullable<ReaderAuth['getVocabularyAccessToken']>
type LibraryPage = Awaited<
  ReturnType<ReturnType<typeof createLearningClient>['getLibraryPage']>
>

export default function VocabularyLibrary({
  getAccessToken,
}: {
  readonly getAccessToken: ReaderAuth['getVocabularyAccessToken']
}) {
  const session = usePrototypeSession()
  const enabled = import.meta.env.VITE_QURAN_VOCABULARY_LEARNING === 'true'

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-ui-background px-4 py-8 font-ui-body text-ui-foreground sm:px-6`}
    >
      <div className="mx-auto grid max-w-2xl justify-items-start gap-4">
        <AccountLink href={vocabularyReaderPath} variant="outline">
          Back to reader
        </AccountLink>
        <h1 className="m-0 font-ui-heading text-3xl font-bold">
          Learned vocabulary
        </h1>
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
          <div>
            <p>Sign in to see the words you’ve learned in the reader.</p>
            <AccountLink href={getSignInHref(new URL(window.location.href))}>
              Sign in to view learned words
            </AccountLink>
          </div>
        )}
      </div>
    </main>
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
    () => createLearningClient(() => getAccessToken(accountId)),
    [accountId, getAccessToken],
  )
  const entriesRegion = useRef<HTMLDivElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const focusAfterSave = useRef<string | 'undo' | undefined>(undefined)
  const focusAfterLoad = useRef<LibraryPage['items'][number]>(undefined)
  const inFlight = useRef(false)
  const libraryRequest = useRef<AbortController>(null)
  const [pending, setPending] = useState(false)
  const [removal, setRemoval] = useState<Removal>()
  const [changeStatus, setChangeStatus] = useState('')
  const [changeError, setChangeError] = useState('')
  const searchControls = useLibrarySearch()
  const query = getLibraryQuery(searchControls.search)
  const [page, setPage] = useState<
    LibraryPage & { readonly resolvedQuery: string | undefined }
  >()
  const activePage = page?.resolvedQuery === query ? page : undefined
  const entries = activePage?.items
  const [loadingMore, setLoadingMore] = useState(false)
  const [continuationFailed, setContinuationFailed] = useState(false)
  const [retrievalFailed, setRetrievalFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: the attempt refreshes the same library
  useEffect(() => {
    const request = new AbortController()
    libraryRequest.current = request

    setLoadingMore(false)
    setContinuationFailed(false)
    setRetrievalFailed(false)
    setPage((previousPage) => {
      if (
        previousPage?.resolvedQuery === undefined ||
        previousPage.resolvedQuery === query
      )
        return previousPage

      // Keep the filter controls mounted while replacing the results.
      return { ...previousPage, resolvedQuery: undefined }
    })

    void client.getLibraryPage(query, request.signal).then(
      (results) => {
        if (request.signal.aborted) return

        setPage({ ...results, resolvedQuery: query })
        setRetrievalFailed(false)
      },
      () => {
        if (!request.signal.aborted) setRetrievalFailed(true)
      },
    )

    return () => libraryRequest.current?.abort()
  }, [client, attempt, query])

  async function loadMore(button: HTMLButtonElement) {
    if (!activePage?.nextCursor || loadingMore || inFlight.current) return

    const request = new AbortController()
    libraryRequest.current?.abort()
    libraryRequest.current = request
    setLoadingMore(true)
    setContinuationFailed(false)

    try {
      const next = await client.getLibraryPage(
        query,
        request.signal,
        activePage.nextCursor,
      )
      if (request.signal.aborted) return

      const shown = new Set(
        activePage.items.map(({ identityKey, group }) =>
          JSON.stringify([identityKey, group?.key]),
        ),
      )
      const unseen = next.items.filter(
        (entry) =>
          !shown.has(JSON.stringify([entry.identityKey, entry.group?.key])),
      )

      if (button === document.activeElement) {
        focusAfterLoad.current = unseen[0]
        if (!unseen.length && !next.nextCursor)
          focusAfterSave.current = 'search'
      }

      setPage({
        ...next,
        resolvedQuery: query,
        items: [...activePage.items, ...unseen],
      })
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof VocabularyLibraryCursorError) {
        if (button === document.activeElement) entriesRegion.current?.focus()
        setAttempt((current) => current + 1)

        return
      }

      setContinuationFailed(true)
    } finally {
      if (!request.signal.aborted) setLoadingMore(false)
    }
  }

  useEffect(() => {
    const refreshOnReturn = (event: PageTransitionEvent) => {
      if (event.persisted && !inFlight.current)
        setAttempt((current) => current + 1)
    }
    window.addEventListener('pageshow', refreshOnReturn)

    return () => window.removeEventListener('pageshow', refreshOnReturn)
  }, [])

  useEffect(() => {
    const destination = focusAfterSave.current
    const newEntry = focusAfterLoad.current
    if (!entries || (!destination && !newEntry)) return

    focusAfterSave.current = undefined
    focusAfterLoad.current = undefined
    const newOrigin =
      newEntry &&
      Array.from(
        entriesRegion.current?.querySelectorAll<HTMLAnchorElement>(
          '[data-learned-origin]',
        ) ?? [],
      ).find(
        ({ dataset }) =>
          dataset.learnedOrigin === newEntry.occurrence &&
          dataset.learnedGroup === newEntry.group?.key,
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
  }, [entries])

  async function saveLibraryChange(save: () => Promise<void>) {
    if (inFlight.current) return

    inFlight.current = true
    libraryRequest.current?.abort()
    setLoadingMore(false)
    setPending(true)
    setChangeError('')

    try {
      await save()
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  function remove(entry: VocabularyLibraryEntry, button: HTMLButtonElement) {
    void saveLibraryChange(async () => {
      const { removalId } = await client.remove(entry.occurrence)

      if (document.activeElement === button) focusAfterSave.current = 'undo'

      setRemoval(removalId ? { entry, removalId } : undefined)
      setPage(
        (current) =>
          current && {
            ...current,
            items: current.items.filter(
              (item) => item.identityKey !== entry.identityKey,
            ),
            totalLearned: Math.max(0, current.totalLearned - 1),
            nextCursor: null,
          },
      )
      setChangeStatus('Removed from known words.')
      setAttempt((current) => current + 1)
    }).catch(() => setChangeError('Could not remove this word. Try again.'))
  }

  function undo() {
    if (!removal) return

    void saveLibraryChange(async () => {
      const { entry, removalId } = removal
      const restored = await client.undo(entry.occurrence, removalId)

      if (document.activeElement === undoButton.current)
        focusAfterSave.current = restored.occurrence

      setRemoval(undefined)
      setChangeStatus('Restored to known words.')
      setAttempt((current) => current + 1)
    }).catch((error: unknown) => {
      if (error instanceof VocabularyRemovalChangedError) {
        if (document.activeElement === undoButton.current)
          entriesRegion.current?.focus()
        setRemoval(undefined)
        setChangeStatus('')
        setChangeError('A newer change superseded this removal.')
        setAttempt((current) => current + 1)

        return
      }

      setChangeError('Could not undo this removal. Try again.')
    })
  }

  return (
    <div ref={entriesRegion} tabIndex={-1} className="grid w-full gap-4">
      {retrievalFailed && (
        <div>
          <p role="alert">Could not load learned words.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                entriesRegion.current?.focus()
                setRetrievalFailed(false)
                setAttempt((current) => current + 1)
              }}
            >
              Try again
            </Button>
            {!page && searchControls.search.grammarMatchingSource === 'qul' && (
              <Button
                variant="outline"
                onClick={() => {
                  entriesRegion.current?.focus()
                  searchControls.updateSearch({
                    ...searchControls.search,
                    grammarMatchingSource: 'quran-com',
                  })
                }}
              >
                Use Quran.com spelling
              </Button>
            )}
          </div>
        </div>
      )}
      {!activePage && !retrievalFailed && (
        <p role="status">Loading learned words…</p>
      )}
      {page && (
        <LibraryResults
          page={page}
          items={activePage?.items}
          searchControls={searchControls}
          pending={pending}
          onRemove={remove}
        >
          <div
            className={
              changeStatus || pending
                ? 'flex flex-wrap items-center gap-3'
                : 'sr-only'
            }
          >
            <p className="m-0" role="status">
              {pending ? 'Saving…' : changeStatus}
            </p>
            {removal && (
              <Button
                ref={undoButton}
                variant="outline"
                aria-disabled={pending}
                onClick={undo}
              >
                Undo removal
              </Button>
            )}
          </div>
          {changeError && (
            <p className="m-0" role="alert">
              {changeError}
            </p>
          )}
        </LibraryResults>
      )}
      {continuationFailed && (
        <p role="alert">Could not load more learned words.</p>
      )}
      {activePage?.nextCursor && (
        <Button
          variant="outline"
          aria-disabled={loadingMore || pending}
          onClick={(event) => void loadMore(event.currentTarget)}
        >
          {loadingMore ? 'Loading more words…' : 'Load more words'}
        </Button>
      )}
    </div>
  )
}
