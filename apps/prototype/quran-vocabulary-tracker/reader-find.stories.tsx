import type { Meta, StoryObj } from '@storybook/react-vite'
import { useMemo, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import { type FindView, ReaderFind } from './search/reader-find'

function FindExample({ initialView }: { readonly initialView: FindView }) {
  const [view, setView] = useState(initialView)
  const [page, setPage] = useState(19)
  const source = useMemo(
    () => createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS),
    [],
  )

  return (
    <>
      <Button
        icon="search"
        size="compact"
        variant="ghost"
        onClick={() => setView(initialView)}
      >
        Find on page {page}
      </Button>

      <ReaderFind
        view={view}
        page={page}
        showVocabulary
        loadWords={source.loadWords}
        chapters={{ state: { status: 'ready', chapters }, retry: () => {} }}
        onClose={() => setView('closed')}
        onJump={(nextPage) => {
          setPage(nextPage)
          setView('closed')
        }}
        onSelect={() => setView('closed')}
        onViewChange={setView}
      />
    </>
  )
}

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Find',
  component: FindExample,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof FindExample>

export default meta
type Story = StoryObj<typeof meta>

export const Surahs: Story = { args: { initialView: 'browse' } }

export const ReferencePreview: Story = {
  args: { initialView: 'search' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Search the Quran' }),
      '1:3',
    )
    await userEvent.click(
      canvas.getByRole('button', { name: /^Search Quran$/ }),
    )
    await canvas.findByRole('button', { name: 'Open aayah 1:3 in the reader' })
  },
}

export const InvalidPage: Story = {
  args: { initialView: 'page' },
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole('spinbutton', { name: 'Page number' })
    await userEvent.clear(field)
    await userEvent.type(field, '605')
    await userEvent.click(canvas.getByRole('button', { name: 'Go' }))
    await canvas.findByRole('alert')
  },
}
