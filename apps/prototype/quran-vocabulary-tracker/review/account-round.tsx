import { useState, useMemo, useRef } from 'react'
import { Button, Skeleton } from '@scratch-pages/ui'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import { useReadingEdition } from '@prototype/src/app/reading-settings'
import { createEditionSource } from '@prototype/src/features/mushaf/edition-source'
import { useWordMeaning } from '@prototype/src/features/qul/use-word-meaning'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import { getLibraryOrigin } from '../library/library-origin'
import {
  loadPracticeWords,
  PracticePassage,
  type WordSource,
} from './practice-words'
import { Card } from './practice-round'
import { ResultWord, ReviewResults } from './review-results'
import type { ReviewClient, Round } from './client'
import { formatReviewDate } from './review-date'
import { SaveButton } from '../save-button'
import { modeLabels } from './review-mode'

type PracticeContext = {
  readonly cache: ReturnType<typeof useAccountQueryClient>
  readonly source: ReturnType<typeof createEditionSource>
  readonly loadMeanings: WordSource['loadMeanings']
}

function usePracticePage(
  page: number | undefined,
  { cache, source, loadMeanings }: PracticeContext,
) {
  return useQuery(
    {
      queryKey: ['words', source.id, page],
      enabled: !!page,
      staleTime: Infinity,
      gcTime: Infinity,
      queryFn: ({ signal }) => {
        if (!page || !('loadWords' in source))
          throw new Error('Page unavailable')

        return loadPracticeWords({
          page,
          getPageWords: (number) => source.loadWords(number, { signal }),
          loadMeanings,
        })
      },
    },
    cache,
  )
}

function AccountResultWord({
  attempt,
  context,
  featured,
}: {
  readonly attempt: Round['attempts'][number]
  readonly context: PracticeContext
  readonly featured: boolean
}) {
  const { page } = getLibraryOrigin(attempt.word, context.source.edition)
  const result = useRef<HTMLFieldSetElement>(null)
  const words = usePracticePage(page, context)
  const word = words.data?.find((item) => item.ref === attempt.word)

  function renderWord() {
    if (words.isFetching) return <Skeleton className="h-20 w-full" />

    if (word?.meaning) return <ResultWord word={word} featured={featured} />

    return (
      <div role="alert">
        Word unavailable.
        <Button
          variant="ghost"
          onClick={() => {
            result.current?.focus()
            void words.refetch()
          }}
        >
          Retry loading word
        </Button>
      </div>
    )
  }

  return (
    <fieldset
      ref={result}
      aria-label="Review result"
      tabIndex={-1}
      className="m-0 grid min-w-0 gap-1 border-0 p-0"
    >
      {renderWord()}

      {attempt.due && (
        <span className="text-sm text-ui-muted">
          Due {formatReviewDate(attempt.due)}
        </span>
      )}
    </fieldset>
  )
}

export function AccountRound({
  initial,
  client,
  finish,
  onSaved,
  onEnd = finish,
  backLabel = 'Back to vocabulary',
}: {
  readonly initial: Round
  readonly client: ReviewClient
  readonly finish: () => void
  readonly onSaved?: () => void
  readonly onEnd?: () => void
  readonly backLabel?: string
}) {
  const [round, setRound] = useState(initial)
  const cache = useAccountQueryClient()
  const edition = useReadingEdition()
  const source = useMemo(() => createEditionSource(edition), [edition])
  const { loadMeanings } = useWordMeaning(null)
  const current = round.words[round.attempts.length]
  const page = current && getLibraryOrigin(current, edition).page
  const context = { cache, source, loadMeanings }
  const words = usePracticePage(round.existing ? undefined : page, context)
  const save = useMutation(
    {
      mutationFn: ({
        answer,
      }: {
        readonly answer: Parameters<ReviewClient['rate']>[1]
        readonly choice?: boolean
      }) => client.rate(round.id, answer),
      onSuccess: (next, { choice }) => {
        if (!choice) setRound(next)

        onSaved?.()
      },
      networkMode: 'always',
    },
    cache,
  )

  const missed = round.attempts
    .filter((item) => item.rating === 'missed')
    .map((item) => item.word)
  const retry = useMutation(
    {
      mutationFn: () => client.start(missed, round.mode, round.id),
      onSuccess: setRound,
      networkMode: 'always',
    },
    cache,
  )

  if (round.existing)
    return (
      <ContinueReview
        client={client}
        round={round}
        onEnd={onEnd}
        resume={() => setRound({ ...round, existing: false })}
      />
    )

  if (!current)
    return (
      <ReviewResults
        first={round.first}
        attempts={round.attempts.map((attempt) => ({
          ...attempt,
          ref: attempt.word,
          render: (featured) => (
            <AccountResultWord
              attempt={attempt}
              context={context}
              featured={featured}
            />
          ),
        }))}
        retry={missed.length ? () => retry.mutate() : undefined}
        pending={retry.isPending}
        failed={retry.isError}
        finish={finish}
        backLabel={backLabel}
      />
    )

  const word = words.data?.find((item) => item.ref === current)

  if (words.isFetching)
    return (
      <>
        <p className="sr-only" role="status">
          Loading word…
        </p>

        <section
          aria-label="Review card"
          aria-busy="true"
          className="flex flex-1 flex-col gap-3"
        >
          <Skeleton className="my-3 h-5 w-24" />

          <Skeleton className="h-1 w-full" />

          <div className="my-auto grid justify-items-center gap-6">
            <Skeleton className="h-6 w-56" />

            <Skeleton className="h-20 w-40" />

            <Skeleton className="h-5 w-40" />

            <Skeleton className="h-12 w-48" />
          </div>

          <Skeleton className="h-12 w-full" />
        </section>
      </>
    )

  const locked = save.isPending || save.isError

  return (
    <>
      {word?.meaning ? (
        <Card
          key={current}
          word={word}
          passage={
            round.mode === 'mushaf' &&
            page && <PracticePassage page={page} source={source} word={word} />
          }
          locked={locked}
          saving={save.isPending ? save.variables.answer.rating : undefined}
          aayah={
            words.data?.filter(
              (item) =>
                getAayahReference(item.ref) === getAayahReference(current),
            ) ?? []
          }
          position={round.attempts.length + 1}
          total={round.words.length}
          rate={(rating, hinted) =>
            save.mutate({ answer: { word: current, rating, hinted } })
          }
          choices={
            round.mode !== 'mushaf'
              ? {
                  mode: round.mode,
                  select: (rating, hinted) =>
                    save.mutate({
                      answer: { word: current, rating, hinted },
                      choice: true,
                    }),
                  advance: () => {
                    if (save.data) setRound(save.data)
                  },
                }
              : undefined
          }
        />
      ) : (
        <>
          <p role="alert">
            Could not load {current} with a meaning. Retry or skip without
            changing its schedule.
          </p>

          <Button disabled={locked} onClick={() => void words.refetch()}>
            Retry
          </Button>

          <SaveButton
            busy={save.isPending}
            disabled={locked}
            variant="outline"
            onClick={() =>
              save.mutate({
                answer: { word: current, rating: 'skipped', hinted: false },
              })
            }
          >
            Skip
          </SaveButton>
        </>
      )}

      <p role="status" className="sr-only">
        {save.isPending && 'Saving answer…'}
      </p>

      {save.isError && (
        <>
          <p role="alert">
            Could not confirm your answer. Check your connection and try again.
          </p>

          <Button icon="retry" onClick={() => save.mutate(save.variables)}>
            Retry save
          </Button>
        </>
      )}
    </>
  )
}

export function ContinueReview({
  client,
  round,
  resume,
  onEnd,
}: {
  readonly client: ReviewClient
  readonly round: Round
  readonly resume: () => void
  readonly onEnd: () => void
}) {
  const cache = useAccountQueryClient()
  const end = useMutation(
    {
      mutationFn: () => client.end(round.id),
      onSuccess: onEnd,
      networkMode: 'always',
    },
    cache,
  )

  return (
    <section className="my-4 grid gap-2">
      <h2 className="m-0 text-xl">Review in progress</h2>

      <strong>{modeLabels[round.mode]}</strong>

      <p className="m-0">
        {round.attempts.length} of {round.words.length} answered. Ending keeps
        your saved answers.
      </p>

      <Button disabled={end.isPending} onClick={resume}>
        Resume review
      </Button>

      <Button
        disabled={end.isPending}
        variant="outline"
        onClick={() => end.mutate()}
      >
        End round
      </Button>

      {end.isError && <p role="alert">Could not end this round. Try again.</p>}
    </section>
  )
}
