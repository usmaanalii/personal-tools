import { Button } from '@scratch-pages/ui'
import { useReadingEdition } from '@prototype/src/app/reading-settings'
import { getLibraryOrigin } from '../library/library-origin'
import { vocabularyReaderPath } from '../paths'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import { useMutation } from '@tanstack/react-query'
import { type ComponentProps, useRef } from 'react'
import { SaveButton } from '../save-button'
import type { useVocabularyLearning } from '../use-vocabulary-learning'
import { AccountRound } from './account-round'
import { AddToReview } from './add-to-review'
import { ReviewDialog } from './page-practice'

export function PracticeLabel({
  word,
  missedWord,
}: {
  readonly word: string
  readonly missedWord: string
}) {
  const edition = useReadingEdition()

  if (word === missedWord)
    return (
      <strong className="rounded-sm bg-amber-100 px-2 py-1 text-sm text-amber-950">
        Needs practice
      </strong>
    )

  const { page } = getLibraryOrigin(missedWord, edition)
  const query = new URLSearchParams({
    page: String(page),
    view: 'word',
    word: missedWord,
  })

  return (
    <a
      className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-foreground underline underline-offset-4"
      href={`${vocabularyReaderPath}?${query}`}
    >
      Go to missed word
    </a>
  )
}

export function WordPractice({
  client,
  word,
  practice: currentPractice,
  refresh,
}: Pick<ComponentProps<typeof AddToReview>, 'client' | 'word'> &
  Pick<ReturnType<typeof useVocabularyLearning>, 'practice' | 'refresh'>) {
  const cache = useAccountQueryClient()
  const returning = useRef(false)
  const start = useMutation(
    {
      mutationFn: (
        target: Exclude<typeof currentPractice, 'unavailable' | undefined>,
      ) => client.start([target.word], 'guided'),
      networkMode: 'always',
    },
    cache,
  )

  const practice = start.isError
    ? currentPractice
    : (start.variables ?? currentPractice)

  function finish() {
    returning.current = true
    start.reset()
  }

  function restoreFocus(button: HTMLButtonElement | null) {
    if (!button || !returning.current) return

    returning.current = false
    button.focus()
  }

  const add = <AddToReview ref={restoreFocus} client={client} word={word} />

  if (!practice) return add

  if (practice === 'unavailable')
    return (
      <>
        {add}

        <div className="flex basis-full flex-wrap items-center justify-between text-sm">
          <span role="status">Practice status unavailable</span>

          <Button variant="ghost" size="compact" icon="retry" onClick={refresh}>
            Retry practice status
          </Button>
        </div>
      </>
    )

  if (practice.word !== word) return add

  return (
    <>
      <div className="grid flex-1 basis-32 gap-2">
        <SaveButton
          ref={restoreFocus}
          size="compact"
          busy={start.isPending}
          aria-disabled={start.isPending}
          onClick={() => {
            if (!start.isPending) start.mutate(practice)
          }}
        >
          Practise now
        </SaveButton>

        {start.isError && (
          <p role="alert">Could not start practice. Try again.</p>
        )}
      </div>

      {start.data && (
        <ReviewDialog title="Vocabulary review" onClose={finish}>
          <AccountRound
            initial={start.data}
            client={client}
            finish={finish}
            onSaved={refresh}
            backLabel="Back to word"
          />
        </ReviewDialog>
      )}
    </>
  )
}
