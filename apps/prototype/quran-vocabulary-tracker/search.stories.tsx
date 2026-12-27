import { vocabularyTypeClassName } from './vocabulary-type'
import '@scratch-pages/design-tokens/catalogue.css'
import { Button } from '@scratch-pages/ui'
import { type ComponentProps, useLayoutEffect, useRef, useState } from 'react'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { SearchResults } from '@prototype/src/features/quran/search/search-results'

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Search results',
  component: SearchResults,
  parameters: { layout: 'centered' },
  args: {
    onSelect: () => {},
    onRetry: () => {},
    onNextPage: () => {},
    getVerseHref: () => '#reader',
  },
  decorators: [
    (Story) => (
      <main
        className={`${vocabularyTypeClassName} box-border w-full max-w-2xl bg-ui-background p-4 text-ui-foreground **:box-border`}
      >
        <h1 className="font-ui-heading text-3xl font-bold">Search Quran</h1>

        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof SearchResults>

export default meta
type Story = StoryObj<typeof meta>

const results = {
  status: 'ready',
  coverage: 'complete',
  matchingAyahs: 2,
  nextPage: '2',
  results: [
    {
      chapter: 1,
      verse: 3,
      chapterName: 'Al-Fātiḥah',
      arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
      translation: 'The Most Compassionate, Most Merciful,',
      translationName: 'The Clear Quran',
    },
  ],
} satisfies ComponentProps<typeof SearchResults>['state']

export const Results: Story = { args: { state: results } }

export const Loading: Story = { args: { state: { status: 'loading' } } }
export const Failure: Story = { args: { state: { status: 'error' } } }
export const Empty: Story = {
  args: {
    state: {
      status: 'ready',
      coverage: 'complete',
      matchingAyahs: 0,
      nextPage: null,
      results: [],
    },
  },
}

export const Slate: Story = {
  ...Results,
  decorators: [
    (Story) => (
      <div
        data-theme="catalogue-slate"
        className="bg-ui-background p-4 text-ui-foreground"
      >
        <Story />
      </div>
    ),
  ],
}

export const PartialCoverage: Story = {
  args: {
    state: { ...results, coverage: 'limited' },
    onRetryPartial: () => {},
  },
}

function ResultReturn() {
  const [destination, setDestination] = useState<string>()
  const resultButton = useRef<HTMLButtonElement | null>(null)
  const back = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (destination) back.current?.focus()
    else resultButton.current?.focus()
  }, [destination])

  return (
    <>
      <div hidden={Boolean(destination)}>
        <SearchResults
          state={results}
          onSelect={(chapter, verse, trigger) => {
            resultButton.current = trigger
            setDestination(`${chapter}:${verse}`)
          }}
          onRetry={() => {}}
          onNextPage={() => {}}
        />
      </div>

      {destination && (
        <>
          <Button
            icon="back"
            size="compact"
            variant="ghost"
            ref={back}
            onClick={() => setDestination(undefined)}
          >
            Back to results
          </Button>

          <MushafPage
            number={1}
            highlightedAyah={destination}
            assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
          />
        </>
      )}
    </>
  )
}

export const ReturnToResult: Story = {
  args: { state: results },
  render: () => <ResultReturn />,
  play: async ({ canvas, userEvent }) => {
    const result = canvas.getByRole('button', { name: /Al-Fātiḥah 1:3/ })
    await userEvent.click(result)
    await userEvent.click(
      canvas.getByRole('button', { name: 'Back to results' }),
    )

    if (result !== document.activeElement)
      throw new Error('Focus did not return to the selected result')
  },
}
