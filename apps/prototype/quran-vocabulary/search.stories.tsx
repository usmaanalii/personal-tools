import '@scratch-pages/design-tokens/catalogue.css'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { SearchResults } from '../quran/search-results'

const meta = {
  title: 'Prototypes/Quran vocabulary/Search results',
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
      <main className="box-border w-full max-w-2xl bg-ui-background p-4 font-ui-body text-ui-foreground **:box-border">
        <h1 className="font-ui-heading text-3xl font-bold">Search Quran</h1>
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof SearchResults>

export default meta
type Story = StoryObj<typeof meta>

export const Results: Story = {
  args: {
    state: {
      status: 'ready',
      coverage: 'limited',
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
    },
  },
}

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
