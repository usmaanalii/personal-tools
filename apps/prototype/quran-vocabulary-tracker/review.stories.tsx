import { Button } from '@scratch-pages/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import { PagePractice } from './review/page-practice'
import { vocabularyTypeClassName } from './vocabulary-type'

function ReviewExample() {
  const [open, setOpen] = useState(true)
  const [source] = useState(() =>
    createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS),
  )

  return (
    <div className={vocabularyTypeClassName}>
      <Button aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Review
      </Button>

      {open && (
        <PagePractice
          page={3}
          source={source}
          getPageWords={(page) => source.loadWords(page, {})}
          loadMeanings={async () => ({
            '2:6:1': 'Indeed',
            '2:8:2': 'the people',
          })}
          learning={{
            verifiedWords: new Set(['2:6:1', '2:8:2']),
            knownWords: new Set(['2:6:1']),
            verifying: false,
            lookupFailed: false,
            refresh: () => {},
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Review',
  component: ReviewExample,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ReviewExample>

export default meta

export const CurrentPage: StoryObj<typeof meta> = {
  name: 'Current page',
}
