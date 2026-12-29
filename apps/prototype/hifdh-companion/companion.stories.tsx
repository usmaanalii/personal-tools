import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Delay } from './delay'
import { SessionReview } from './review'

function HintExample() {
  const [seconds, change] = useState(5)
  const [enabled, setEnabled] = useState(true)
  const [autoPractice, setAutoPractice] = useState(false)
  const [open, setOpen] = useState(false)
  const [review, setReview] = useState(false)

  return (
    <main className="mx-auto flex h-dvh max-w-sm flex-col gap-4 bg-ui-surface p-4 text-ui-foreground [&_button]:min-h-11 [&_button]:rounded-lg">
      {review ? (
        <SessionReview number={604} hints={['112:1:1', '112:3:2', '112:3:3']} />
      ) : (
        <p>
          Adjust automatic hints, then finish to review sample hints from
          Al-Ikhlas.
        </p>
      )}

      <div className="flex gap-2">
        {!review && (
          <Delay
            autoPractice={autoPractice}
            togglePractice={() => setAutoPractice(!autoPractice)}
            seconds={seconds}
            change={change}
            open={open}
            setOpen={setOpen}
            enabled={enabled}
            toggle={() => setEnabled(!enabled)}
          />
        )}

        <button
          type="button"
          className="grow bg-green-900 text-white"
          onClick={() => setReview(!review)}
        >
          {review ? 'Done' : 'Finish'}
        </button>
      </div>
    </main>
  )
}

const meta = {
  title: 'Prototypes/Hifdh Companion',
  component: HintExample,
} satisfies Meta<typeof HintExample>
export default meta
export const AutomaticHints: StoryObj<typeof meta> = {}
export const NoHints: StoryObj<typeof meta> = {
  render: () => (
    <div className="flex h-dvh flex-col">
      <SessionReview number={604} hints={[]} />
    </div>
  ),
}
