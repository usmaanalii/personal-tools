import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Compare } from './compare'
import { buildTake } from './take.test-data'
import { getPassageLabel } from './reference'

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
export const CompareTakes: StoryObj<typeof meta> = {}
