import { AccountLink, Button } from '@scratch-pages/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { WordDialog } from './word-dialog'
import { LearningActions } from './learning-actions'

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

type LearningState = 'guest' | 'known' | 'unknown' | 'pending' | 'error'

function renderLearningControls(state: LearningState | undefined) {
  if (!state) return null

  if (state === 'guest') {
    return <AccountLink href="/sign-in/">Sign in to learn</AccountLink>
  }

  return (
    <LearningActions
      action={state === 'known' ? 'remove' : 'learn'}
      canUndo={false}
      pending={state === 'pending'}
      failed={state === 'error'}
      onAction={() => {}}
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
  const [open, setOpen] = useState(Boolean(learningState))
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
    <>
      <Button onClick={() => setOpen(true)}>Open word details</Button>
      <WordDialog
        selected={open ? (words[index] ?? null) : null}
        loadingWord={loadingWord}
        meaning={meaning}
        learning={renderLearningControls(learningState)}
        navigationError={null}
        onOpenChange={setOpen}
        onCloseAutoFocus={undefined}
        onPrevious={() => moveWord(-1)}
        onNext={() => moveWord(1)}
        onRetryMeaning={() =>
          setMeaning(words[index]?.meaning ?? 'Meaning unavailable')
        }
      />
    </>
  )
}

const meta = {
  title: 'Prototypes/Quran vocabulary/Word details',
  component: WordDialogExample,
  args: {
    initialMeaning: 'and those who seclude themselves for devotion and prayer',
    loadingWord: false,
  },
} satisfies Meta<typeof WordDialogExample>

export default meta
type Story = StoryObj<typeof meta>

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
