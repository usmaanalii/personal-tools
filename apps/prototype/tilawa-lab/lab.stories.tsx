import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Compare } from './compare'
import { buildTake } from './take.test-data'
import { getPassageLabel } from '../src/features/recitation/reference'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import {
  buildPlan,
  getProgress,
  initialProgress,
} from '../src/features/recitation/recall'

const sample = buildPlan(121, 'qul-1405h')

function QuietExample() {
  const [position, setPosition] = useState(initialProgress)

  return (
    <main className="mx-auto max-w-sm bg-ui-surface p-3 font-ui-body text-ui-foreground">
      <h1 className="text-center font-serif text-xl">Al-Ma’idah · Page 121</h1>

      <MushafPage
        number={121}
        assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
        recall={{
          ...position,
          visible: new Set(sample.words.slice(0, position.through + 1)),
        }}
      />

      <div className="flex justify-between gap-3 [&_button]:min-h-11 [&_button]:grow [&_button]:rounded-lg">
        <button
          type="button"
          disabled={position.through + 1 >= sample.words.length}
          onClick={() =>
            setPosition((previous) => getProgress(sample, previous, 'hint'))
          }
        >
          Hint
        </button>

        <button
          type="button"
          className="bg-green-900 text-white"
          onClick={() => setPosition(initialProgress)}
        >
          Recite again
        </button>
      </div>
    </main>
  )
}

function ComparisonExample() {
  const [takes, setTakes] = useState(() => [
    buildTake({ id: 2, passage: null, flags: [] }),
    buildTake({ decisions: { omission: 'Agree' } }),
  ])
  const [selection, setSelection] = useState('')

  return (
    <main className="mx-auto max-w-md bg-[#fcfaf4] p-4 font-ui-body text-green-950 [&_button]:min-h-11 [&_button]:rounded-lg">
      <Compare
        takes={takes}
        open={(take) => setSelection(getPassageLabel(take.passage))}
        remove={(id) =>
          setTakes((current) => current.filter((item) => item.id !== id))
        }
      />

      {selection && (
        <p>Selected {selection}. This example contains no audio.</p>
      )}
    </main>
  )
}

const meta = {
  title: 'Technology investigations/Tilawa Lab',
  component: ComparisonExample,
} satisfies Meta<typeof ComparisonExample>
export default meta
export const QuietPage: StoryObj<typeof meta> = {
  render: () => <QuietExample />,
}
export const CompareTakes: StoryObj<typeof meta> = {}
