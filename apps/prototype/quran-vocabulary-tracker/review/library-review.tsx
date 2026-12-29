import { createContext, useContext, useState, type ReactNode } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { ReviewDialog, ReviewMode } from './page-practice'
import { AccountRound, ContinueReview } from './account-round'
import { Button } from '@scratch-pages/ui'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import { useReadingEdition } from '@prototype/src/app/reading-settings'
import { useWordMeaning } from '@prototype/src/features/qul/use-word-meaning'
import {
  vocabularyBatchLimit,
  type VocabularyLibraryEntry,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { reviewEnabled, type ReviewClient } from './client'
import { formatReviewDate } from './review-date'

const Selection = createContext<{
  readonly picked: readonly string[]
  readonly toggle: (word: string) => void
} | null>(null)

export function ReviewPick({
  entry,
}: {
  readonly entry: VocabularyLibraryEntry
}) {
  const selection = useContext(Selection)

  if (!selection || !entry.meaning?.trim()) return null

  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
      <input
        className="size-5 accent-ui-primary"
        type="checkbox"
        checked={selection.picked.includes(entry.occurrence)}
        onChange={() => selection.toggle(entry.occurrence)}
      />
      Select <span className="sr-only">{entry.occurrence}</span>
    </label>
  )
}

export function LibraryReview({
  client,
  children,
}: {
  readonly client: ReviewClient
  readonly children: ReactNode
}) {
  const edition = useReadingEdition()
  const cache = useAccountQueryClient()
  const { loadMeanings } = useWordMeaning(null)
  const [showList, setShowList] = useState(false)
  const [open, setOpen] = useState(false)
  const [inMushaf, setInMushaf] = useState(false)
  const [picked, setPicked] = useState<readonly string[]>([])
  const meanings = useQuery(
    {
      queryKey: ['meanings'],
      queryFn: loadMeanings,
      enabled: open && (showList || !!picked.length),
      staleTime: Infinity,
    },
    cache,
  )
  const query = useQuery(
    {
      queryKey: ['review'],
      enabled: open,
      queryFn: ({ signal }) => client.state(signal),
    },
    cache,
  )
  const data = query.isSuccess && !query.isFetching ? query.data : undefined
  const start = useMutation(
    {
      mutationFn: async () => {
        if (!data?.active)
          return client.start(picked, inMushaf ? 'mushaf' : 'guided')

        const latest = await query.refetch({ throwOnError: true })

        return latest.data?.active
      },
      networkMode: 'always',
    },
    cache,
  )

  function finish() {
    start.reset()
    setPicked([])
    void query.refetch()
  }

  if (!reviewEnabled || edition === 'foundation-1441h') return children

  function toggle(word: string) {
    setPicked((current) =>
      current.includes(word)
        ? current.filter((item) => item !== word)
        : [...current, word].slice(0, vocabularyBatchLimit),
    )
  }

  const due =
    data?.items
      .filter((item) => item.due && item.due <= data.today)
      .map((item) => item.word) ?? []
  const difficult =
    data?.items.filter((item) => item.difficult).map((item) => item.word) ?? []
  const nextDate = data?.items.find((item) => item.due)?.due

  return (
    <>
      {start.data && (
        <ReviewDialog title="Vocabulary review" onClose={finish}>
          <AccountRound initial={start.data} client={client} finish={finish} />
        </ReviewDialog>
      )}

      <Button
        aria-expanded={open}
        variant="outline"
        onClick={() => setOpen(!open)}
      >
        {open ? 'Close selection' : 'Choose for review'}
      </Button>

      {open && query.isFetching && <p role="status">Loading review…</p>}

      {open && query.isError && (
        <>
          <p role="alert">
            Could not load your review. Check your connection and sign in again
            if needed.
          </p>

          <Button icon="retry" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </>
      )}

      {open && data?.active && (
        <ContinueReview
          client={client}
          round={data.active}
          onEnd={finish}
          resume={() => start.mutate()}
        />
      )}

      {open && data && !data.active && (
        <section
          aria-label="Review selection"
          className="my-3 grid gap-3 rounded-ui-control border border-ui-border p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-xl">Choose words</h2>

            <output>{picked.length} selected</output>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!data.suggested.length}
              onClick={() => setPicked(data.suggested)}
            >
              Suggested ({data.suggested.length})
            </Button>

            <Button
              variant="outline"
              disabled={!due.length}
              onClick={() => setPicked(due.slice(0, vocabularyBatchLimit))}
            >
              Due today ({due.length})
            </Button>

            <Button
              variant="outline"
              disabled={!difficult.length}
              onClick={() =>
                setPicked(difficult.slice(0, vocabularyBatchLimit))
              }
            >
              Needs practice ({difficult.length})
            </Button>
          </div>

          {picked.length === vocabularyBatchLimit && (
            <p role="status">
              Up to {vocabularyBatchLimit} words per round. Remove one to select
              another.
            </p>
          )}

          {!due.length && nextDate && (
            <p className="m-0 text-sm text-ui-muted">
              Next review · {formatReviewDate(nextDate)}
            </p>
          )}

          {data.items.length > 0 && (
            <details
              onToggle={(event) => setShowList(event.currentTarget.open)}
            >
              <summary className="cursor-pointer py-3 font-semibold text-ui-primary">
                In review ({data.items.length})
              </summary>

              <div className="max-h-56 overflow-y-auto">
                {showList &&
                  data.items.map(({ word, due, difficult }) => (
                    <label
                      className="flex min-h-12 cursor-pointer flex-wrap items-center gap-2 border-t border-ui-border py-2 text-sm"
                      key={word}
                    >
                      <input
                        type="checkbox"
                        className="size-5 accent-ui-primary"
                        checked={picked.includes(word)}
                        onChange={() => toggle(word)}
                      />

                      <span>{word}</span>

                      <span className="flex-1">{meanings.data?.[word]}</span>

                      <span>
                        {due ? `Due ${formatReviewDate(due)}` : 'New'}
                      </span>

                      {difficult && (
                        <span className="font-semibold">Needs practice</span>
                      )}
                    </label>
                  ))}
              </div>
            </details>
          )}

          <ReviewMode inMushaf={inMushaf} setInMushaf={setInMushaf} />

          {!picked.length && (
            <p className="m-0 text-sm text-ui-muted">
              Select at least one word to start.
            </p>
          )}

          <div className="flex max-h-44 flex-wrap gap-1 overflow-y-auto">
            {picked.map((word) => (
              <Button
                key={word}
                variant="outline"
                className="max-w-full text-sm"
                aria-label={[
                  'Remove',
                  meanings.data?.[word],
                  word,
                  'from review selection',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => toggle(word)}
              >
                <span className="truncate">{meanings.data?.[word]}</span> {word}{' '}
                <span aria-hidden="true">×</span>
              </Button>
            ))}
          </div>

          <Button
            disabled={!picked.length || start.isPending}
            onClick={() => start.mutate()}
          >
            Start review
          </Button>

          {start.isError && (
            <p role="alert">
              Could not start your review. Check your connection and selection,
              then try again.
            </p>
          )}
        </section>
      )}

      <Selection.Provider
        value={open && data && !data.active ? { picked, toggle } : null}
      >
        {children}
      </Selection.Provider>
    </>
  )
}
