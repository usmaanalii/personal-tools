import { PrototypeStoryLink } from '../src/app/prototype-story-link'
import { ArabicFont } from '../src/features/quran/arabic-presentation'
import { type ComponentProps, useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { buildOpeningVerse, chapters } from './quran-fixtures.test-data'
import { VerseView } from './verse-view'
import { ReaderWordDetails } from './reader-word-details'
import { useWordSelection } from './use-word-selection'
import { readerDocumentClassName } from './reader-styles'

function VerseReadingExample({
  layout = 'stacked',
}: Pick<ComponentProps<typeof VerseView>, 'layout'>) {
  const [saved, setSaved] = useState(false)
  const [active, setActive] = useState(false)
  const [verse] = useState(buildOpeningVerse)
  const heading = useRef<HTMLHeadingElement>(null)
  const selection = useWordSelection({
    verses: [verse],
    verseCount: verse.number,
    page: 1,
    commitPage: () => {},
  })
  return (
    <main
      className={`${readerDocumentClassName} min-h-screen bg-ui-background p-4 font-ui-body text-ui-foreground sm:p-8`}
    >
      <h1 ref={heading} tabIndex={-1} className="font-ui-heading text-2xl">
        Al-Fātiḥah
      </h1>
      <p className="text-sm text-ui-muted">
        Dr. Mustafa Khattab, The Clear Quran · Quran Foundation
      </p>
      <ArabicFont />
      <div className="verse-list rounded-ui-card bg-ui-surface p-4">
        <VerseView
          verse={verse}
          chapter={chapters[0]}
          saved={saved}
          active={active}
          layout={layout}
          selectedWord={selection.word}
          onSelectWord={selection.select}
          onBookmark={() => setSaved((value) => !value)}
          onActivate={() => setActive(true)}
        />
        <ReaderWordDetails
          selection={selection}
          chapterName={chapters[0].name}
          readingFocusRef={heading}
          onRetryGrammar={async () => 'failed'}
        />
      </div>
    </main>
  )
}

const meta = {
  title: 'Prototypes/Quran reader',
  id: 'playground-quran-verse-reading',
  component: VerseReadingExample,
  tags: ['autodocs'],
  argTypes: {
    layout: {
      options: ['stacked', 'parallel'],
      control: 'select',
      description:
        'App-owned presentation variant. Feature data, controls and actions are unchanged.',
    },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Open the Quran reader or compare its verse presentation with sample content.',
      },
    },
  },
} satisfies Meta<typeof VerseReadingExample>

export default meta
type Story = StoryObj<typeof meta>

export const OpenPrototype: Story = {
  parameters: { layout: 'centered', controls: { disable: true } },
  render: () => <PrototypeStoryLink path="quran/" />,
}

export const Stacked: Story = {}
export const ParallelTranslation: Story = {
  args: { layout: 'parallel' },
}
