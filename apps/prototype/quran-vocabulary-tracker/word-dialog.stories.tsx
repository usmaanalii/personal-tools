import { vocabularyTypeClassName } from './vocabulary-type'
import { AccountLink, Button } from '@scratch-pages/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef, useState } from 'react'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { WordDialog } from './word-dialog'
import { LearningActions, type LearningAction } from './learning-actions'

const words: readonly (Pick<MushafWordActivation, 'ref' | 'text'> & {
  readonly meaning: string
})[] = [
  {
    ref: '2:125:20',
    text: 'وَٱلۡعَٰكِفِينَ',
    meaning: 'and those who seclude themselves for devotion and prayer',
  },
  { ref: '2:125:21', text: 'وَٱلرُّكَّعِ', meaning: 'and those who bow down' },
]

type LearningState =
  | 'guest'
  | 'known'
  | 'unknown'
  | 'pending'
  | 'error'
  | 'removed'
  | 'unverified'

function WordLearningExample({
  initialState,
}: {
  readonly initialState: LearningState
}) {
  const [state, setState] = useState(initialState)
  const [retryAction, setRetryAction] = useState<LearningAction | undefined>(
    initialState === 'error' ? 'learn' : undefined,
  )

  if (state === 'guest') {
    return <AccountLink href="#sign-in">Sign in to track words</AccountLink>
  }

  return (
    <LearningActions
      action={state === 'known' ? 'remove' : 'learn'}
      canUndo={state === 'removed'}
      pending={state === 'pending' ? 'learn' : undefined}
      retryAction={retryAction}
      onAction={(action) => {
        if (state === 'pending') return

        setRetryAction(undefined)
        setState(action === 'remove' ? 'removed' : 'known')
      }}
    />
  )
}

function WordDialogExample({
  initialMeaning,
  loadingWord,
  learningState,
}: {
  readonly initialMeaning: string
  readonly loadingWord: boolean
  readonly learningState?: LearningState
}) {
  const [open, setOpen] = useState(true)
  const trigger = useRef<HTMLButtonElement>(null)
  const [index, setIndex] = useState(0)
  const [meaning, setMeaning] = useState(initialMeaning)

  function moveWord(direction: -1 | 1) {
    const next = Math.max(0, Math.min(words.length - 1, index + direction))
    const nextWord = words[next]

    setIndex(next)
    if (nextWord && words.some((word) => word.meaning === meaning))
      setMeaning(nextWord.meaning)
  }

  return (
    <div
      className={`${vocabularyTypeClassName} bg-ui-surface text-ui-foreground`}
    >
      <Button ref={trigger} onClick={() => setOpen(true)}>
        Open word details
      </Button>

      <WordDialog
        selected={open ? (words[index] ?? null) : null}
        loadingWord={loadingWord}
        meaning={meaning}
        learning={
          learningState &&
          learningState !== 'unverified' && (
            <WordLearningExample initialState={learningState} />
          )
        }
        learningUnverified={learningState === 'unverified'}
        loadGrammar={async () => ({ status: 'unavailable' })}
        navigationError={null}
        onDismiss={() => {
          setOpen(false)
          trigger.current?.focus()
        }}
        onPrevious={() => moveWord(-1)}
        onNext={() => moveWord(1)}
        onRetryMeaning={() =>
          setMeaning(words[index]?.meaning ?? 'Meaning unavailable')
        }
      />
    </div>
  )
}

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Word details',
  component: WordDialogExample,
  args: {
    initialMeaning: 'and those who seclude themselves for devotion and prayer',
    loadingWord: false,
  },
} satisfies Meta<typeof WordDialogExample>

export default meta
type Story = StoryObj<typeof meta>

export const ExpandedDetails: Story = {
  args: { learningState: 'guest' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByText('Word details', { selector: 'summary' }),
    )
    await canvas.findByText('No verified root for this word.')
  },
}

export const LongMeaning: Story = { args: { learningState: 'guest' } }
export const Loading: Story = { args: { initialMeaning: 'Loading meaning…' } }
export const WordLoading: Story = { args: { loadingWord: true } }
export const MissingMeaning: Story = {
  args: { initialMeaning: 'Meaning unavailable', learningState: 'guest' },
}
export const MeaningFailure: Story = {
  args: { initialMeaning: 'Unable to load meaning' },
}

export const GuestLearning: Story = { args: { learningState: 'guest' } }
export const KnownWord: Story = { args: { learningState: 'known' } }
export const UnknownWord: Story = { args: { learningState: 'unknown' } }
export const SavingLearning: Story = { args: { learningState: 'pending' } }
export const LearningFailure: Story = { args: { learningState: 'error' } }
export const UnverifiedWord: Story = { args: { learningState: 'unverified' } }

export const RetrySave: Story = {
  args: { learningState: 'error' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }))
    await canvas.findByText('Known')
  },
}

export const UndoRemoval: Story = {
  args: { learningState: 'known' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove from known words' }),
    )
    await userEvent.click(canvas.getByRole('button', { name: 'Undo removal' }))
    await canvas.findByText('Known')
  },
}
