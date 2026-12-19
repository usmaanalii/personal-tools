import { Button } from '@scratch-pages/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { WordDialog } from './word-dialog'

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

function WordDialogExample({
  initialMeaning,
  loadingWord,
}: {
  readonly initialMeaning: string
  readonly loadingWord: boolean
}) {
  const [open, setOpen] = useState(false)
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

export const LongMeaning: Story = {}
export const Loading: Story = { args: { initialMeaning: 'Loading meaning…' } }
export const WordLoading: Story = { args: { loadingWord: true } }
export const MissingMeaning: Story = {
  args: { initialMeaning: 'Meaning unavailable' },
}
export const MeaningFailure: Story = {
  args: { initialMeaning: 'Unable to load meaning' },
}
