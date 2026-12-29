import { Button, IconButton } from '@scratch-pages/ui'
import { useQuery, useMutation } from '@tanstack/react-query'
import type { ReviewClient } from './client'
import { AccountRound } from './account-round'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import {
  loadPracticeWords,
  PracticePassage,
  type Word,
  type WordSource,
} from './practice-words'
import type { useVocabularyLearning } from '../use-vocabulary-learning'
import { PracticeRound } from './practice-round'
import type { MushafPageProps } from '@prototype/src/features/mushaf/mushaf-page'

type PracticeProps = WordSource & {
  readonly review?: ReviewClient | undefined
  readonly learning: Pick<
    ReturnType<typeof useVocabularyLearning>,
    'knownWords' | 'verifiedWords' | 'lookupFailed' | 'refresh' | 'verifying'
  >
  readonly source: MushafPageProps['source']
  readonly onClose: () => void
}

type Selection = {
  readonly words: readonly Word[]
  readonly inMushaf: boolean
}

export function PagePractice(props: PracticeProps) {
  const [selection, setSelection] = useState<Selection>()
  const client = useAccountQueryClient()
  const review = props.review
  const start = useMutation(
    {
      mutationFn: async (choice: Selection) => {
        if (!review) throw new Error('Account unavailable')

        return review.start(
          choice.words.map((word) => word.ref),
          choice.inMushaf ? 'mushaf' : 'guided',
        )
      },
      networkMode: 'always',
    },
    client,
  )
  const words = useQuery(
    {
      queryKey: ['practice', props.page],
      queryFn: () => loadPracticeWords(props),
      staleTime: Infinity,
    },
    client,
  )

  function renderPassage(word: Word) {
    return (
      <PracticePassage page={props.page} source={props.source} word={word} />
    )
  }

  if (review && start.data)
    return (
      <ReviewDialog title="Vocabulary review" onClose={props.onClose}>
        <AccountRound
          client={review}
          initial={start.data}
          finish={props.onClose}
          onSaved={props.learning.refresh}
          onEnd={start.reset}
          backLabel="Back to reading"
        />
      </ReviewDialog>
    )

  return (
    <ReviewDialog title={`Review · Page ${props.page}`} onClose={props.onClose}>
      <p className="m-0 text-sm text-ui-muted">
        {review
          ? 'Answers save to your account. Close to pause.'
          : 'Practice preview · Results disappear when you leave.'}
      </p>

      {words.isPending && <p role="status">Loading words…</p>}

      {start.isError && (
        <p role="alert">
          Could not start your review. Check your connection and selection, then
          try again.
        </p>
      )}

      {words.isError && (
        <>
          <p role="alert">Could not load words for this page.</p>

          <Button icon="retry" onClick={() => void words.refetch()}>
            Retry
          </Button>
        </>
      )}

      {selection && words.data && (
        <PracticeRound
          onFinish={props.onClose}
          selection={selection.words}
          words={words.data}
          renderPassage={selection.inMushaf ? renderPassage : undefined}
        />
      )}

      {!selection && words.data && (
        <Picker
          learning={props.learning}
          words={words.data}
          pending={start.isPending}
          onStart={review ? start.mutate : setSelection}
        />
      )}
    </ReviewDialog>
  )
}

export function ReviewDialog({
  title,
  onClose,
  children,
}: {
  readonly title: string
  readonly onClose: () => void
  readonly children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()

    return () => element?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-label="Review"
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={onClose}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-ui-background p-0 text-ui-foreground [--theme-background:#fcfdf9] [--theme-foreground:#152821] [--theme-primary:#713c56] [--theme-primary-hover:#593044] [--theme-on-primary:white]"
    >
      <div className="mx-auto box-border flex h-full max-w-lg flex-col gap-3 px-5 py-3 has-[.mushaf-sheet]:gap-1 has-[.mushaf-sheet]:py-1 has-[.mushaf-sheet]:[&>header]:pb-0">
        <header className="flex items-center justify-between border-b border-ui-border pb-2">
          <strong>{title}</strong>

          <IconButton icon="close" label="Close review" onClick={onClose} />
        </header>

        {children}
      </div>
    </dialog>
  )
}

function Picker({
  pending,
  words,
  learning,
  onStart,
}: {
  readonly learning: PracticeProps['learning']
  readonly pending: boolean
  readonly words: readonly Word[]
  readonly onStart: (selection: Selection) => void
}) {
  const [picked, setPicked] = useState<readonly Word[]>([])
  const [inMushaf, setInMushaf] = useState(false)
  const eligible = words.filter(
    (word) =>
      word.meaning &&
      (!learning.verifiedWords || learning.verifiedWords.has(word.ref)),
  )
  const selection = picked.filter((word) => eligible.includes(word))

  if (learning.verifying) return <p role="status">Loading words…</p>

  if (learning.lookupFailed)
    return (
      <>
        <p role="alert">Could not verify words for this account.</p>

        <Button icon="retry" onClick={learning.refresh}>
          Retry
        </Button>
      </>
    )

  if (!eligible.length)
    return <p role="status">No words with verified meanings on this page.</p>

  function toggle(word: Word) {
    setPicked((current) =>
      current.includes(word)
        ? current.filter((item) => item !== word)
        : [...current, word],
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="m-0 text-2xl font-semibold">Choose words</h2>

        <output className="text-sm font-semibold tabular-nums">
          {selection.length} selected
        </output>
      </div>

      <ReviewMode inMushaf={inMushaf} setInMushaf={setInMushaf} />

      <div className="min-h-32 flex-1 overflow-y-auto">
        {eligible.map((word) => (
          <label
            key={word.ref}
            className="flex min-h-16 cursor-pointer items-center gap-3 border-b border-ui-border px-2 has-checked:bg-ui-primary/10"
          >
            <input
              type="checkbox"
              checked={picked.includes(word)}
              onChange={() => toggle(word)}
              className="size-5 accent-ui-primary"
            />

            <span className="text-sm tabular-nums text-ui-muted">
              {word.ref}
            </span>

            {learning.knownWords.has(word.ref) && (
              <span className="text-sm font-semibold">Known</span>
            )}

            <span
              lang="ar"
              dir="rtl"
              className="flex-1 text-start font-serif text-3xl"
            >
              {word.text}
            </span>
          </label>
        ))}
      </div>

      <Button
        disabled={!selection.length || pending}
        onClick={() => onStart({ words: selection, inMushaf })}
      >
        Start review
      </Button>
    </>
  )
}

export function ReviewMode({
  inMushaf,
  setInMushaf,
}: {
  readonly inMushaf: boolean
  readonly setInMushaf: (value: boolean) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-ui-control bg-ui-surface p-1">
      <Button
        variant="ghost"
        size="compact"
        aria-pressed={!inMushaf}
        onClick={() => setInMushaf(false)}
      >
        Guided recall
      </Button>

      <Button
        variant="ghost"
        size="compact"
        aria-pressed={inMushaf}
        onClick={() => setInMushaf(true)}
      >
        In the Mushaf
      </Button>
    </div>
  )
}
