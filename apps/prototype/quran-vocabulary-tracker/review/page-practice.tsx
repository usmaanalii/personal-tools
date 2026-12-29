import { Button, IconButton } from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState } from 'react'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import type { useWordMeaning } from '@prototype/src/features/qul/use-word-meaning'
import type { useWordNavigation } from '../use-word-navigation'
import type { useVocabularyLearning } from '../use-vocabulary-learning'
import { PracticeRound } from './practice-round'
import {
  MushafPage,
  type MushafPageProps,
} from '@prototype/src/features/mushaf/mushaf-page'

type PracticeProps = {
  readonly learning: Pick<
    ReturnType<typeof useVocabularyLearning>,
    'knownWords' | 'verifiedWords' | 'lookupFailed' | 'refresh' | 'verifying'
  >
  readonly source: MushafPageProps['source']
  readonly page: number
  readonly getPageWords: ReturnType<typeof useWordNavigation>['getPageWords']
  readonly loadMeanings: ReturnType<typeof useWordMeaning>['loadMeanings']
  readonly onClose: () => void
}

async function loadPracticeWords({
  page,
  getPageWords,
  loadMeanings,
}: PracticeProps) {
  const [tokens, meanings] = await Promise.all([
    getPageWords(page),
    loadMeanings(),
  ])

  if (!tokens.length) throw new Error('Page unavailable')

  return tokens.flatMap(({ ref, text }) => {
    if (!ref) return []

    return [{ ref, text, meaning: meanings[ref]?.trim() }]
  })
}

export type Word = Awaited<ReturnType<typeof loadPracticeWords>>[number]

type Selection = {
  readonly words: readonly Word[]
  readonly inMushaf: boolean
}

export function PagePractice(props: PracticeProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selection, setSelection] = useState<Selection>()
  const client = useAccountQueryClient()
  const words = useQuery(
    {
      queryKey: ['practice', props.page],
      queryFn: () => loadPracticeWords(props),
      staleTime: Infinity,
    },
    client,
  )

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()

    return () => element?.close()
  }, [])

  function renderPassage(word: Word) {
    return (
      <section
        aria-label={`Mushaf page ${props.page}`}
        className="grid justify-items-center [--mushaf-available-height:max(21rem,calc(100dvh-23rem))]"
      >
        <MushafPage
          number={props.page}
          source={props.source}
          highlightedWords={[word.ref]}
        />
      </section>
    )
  }

  function finish() {
    dialog.current?.close()
    props.onClose()
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Review"
      onCancel={finish}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-ui-background p-0 text-ui-foreground [--theme-background:#fcfdf9] [--theme-foreground:#152821] [--theme-primary:#713c56] [--theme-primary-hover:#593044] [--theme-on-primary:white]"
    >
      <div className="mx-auto box-border flex h-full max-w-lg flex-col gap-3 px-5 py-3">
        <header className="flex items-center justify-between border-b border-ui-border pb-2">
          <strong>Review · Page {props.page}</strong>

          <IconButton icon="close" label="Close review" onClick={finish} />
        </header>

        <p className="m-0 text-sm text-ui-muted">
          Practice preview · Results disappear when you leave.
        </p>

        {words.isPending && <p role="status">Loading words…</p>}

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
            onFinish={finish}
            selection={selection.words}
            words={words.data}
            renderPassage={selection.inMushaf ? renderPassage : undefined}
          />
        )}

        {!selection && words.data && (
          <Picker
            learning={props.learning}
            words={words.data}
            onStart={setSelection}
          />
        )}
      </div>
    </dialog>
  )
}

function Picker({
  words,
  learning,
  onStart,
}: {
  readonly learning: PracticeProps['learning']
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
        disabled={!selection.length}
        onClick={() => onStart({ words: selection, inMushaf })}
      >
        Start review
      </Button>
    </>
  )
}
