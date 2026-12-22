import '@scratch-pages/design-tokens/catalogue.css'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { VocabularyLibrarySearchPage } from '@scratch-pages/api-contracts/quran-vocabulary'
import type { ComponentProps } from 'react'
import { LibraryResults } from './library/library-results'
import { useLibrarySearch } from './library/library-search'

const examples = [
  {
    identityKey: 'ٱلْحَمْد',
    occurrence: '1:2:1',
    meaning: 'All praise',
    learnedAt: '2026-12-20T12:00:00Z',
  },
  {
    identityKey: 'ٱلْكِتَٰب',
    occurrence: '2:2:2',
    meaning: 'the Book',
    learnedAt: '2026-12-19T12:00:00Z',
  },
  {
    identityKey: 'ٱلْمُتَّقِين',
    occurrence: '2:2:7',
    meaning: 'those who are mindful of Allah',
    learnedAt: '2026-12-18T12:00:00Z',
  },
] as const satisfies VocabularyLibrarySearchPage['items']

type LibraryStoryProps = Pick<
  ComponentProps<typeof LibraryResults>,
  'pending' | 'onRemove' | 'children'
> & {
  readonly entries: VocabularyLibrarySearchPage['items']
  readonly rootItems?: VocabularyLibrarySearchPage['items'] | null
}

function LibraryStory({
  entries,
  rootItems,
  children,
  ...actions
}: LibraryStoryProps) {
  const searchControls = useLibrarySearch()
  const rootGrouping = searchControls.search.group === 'root'
  const items =
    rootGrouping && rootItems !== undefined ? (rootItems ?? undefined) : entries
  const page = {
    items: entries,
    chapters: entries.length ? [1, 2] : [],
    totalLearned: entries.length,
    nextCursor: null,
    hasUnavailableAnnotations: false,
  }

  return (
    <LibraryResults
      items={items}
      page={page}
      searchControls={searchControls}
      {...actions}
    >
      {children}
      {!items && <p role="status">Loading learned words…</p>}
    </LibraryResults>
  )
}

const meta = {
  title: 'Prototypes/Quran vocabulary/Learned vocabulary',
  component: LibraryStory,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  argTypes: {
    entries: {
      description: 'Confirmed words with their original learning context.',
    },
    rootItems: {
      description:
        'Root memberships supplied by the server. Null represents a pending page.',
    },
    pending: { description: 'Whether a change is awaiting confirmation.' },
    onRemove: { description: 'Requests removal of the selected entry.' },
    children: {
      description: 'Feedback and recovery controls for library updates.',
    },
  },
  args: { pending: false, onRemove: () => {} },
  decorators: [
    (Story, { parameters }) => (
      <main
        data-theme={parameters.theme}
        className="mx-auto grid max-w-2xl gap-4 bg-ui-background px-4 py-8 font-ui-body text-ui-foreground"
      >
        <h1 className="m-0 font-ui-heading text-3xl font-bold">
          Learned vocabulary
        </h1>
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof LibraryStory>

export default meta
type Story = StoryObj<typeof meta>

export const Populated: Story = {
  args: { entries: examples },
}

export const Empty: Story = {
  args: { entries: [] },
}

export const SavingRemoval: Story = {
  args: {
    entries: examples,
    pending: true,
    children: (
      <p role="status" className="m-0">
        Saving…
      </p>
    ),
  },
}

export const Slate: Story = {
  args: { entries: examples },
  parameters: { theme: 'catalogue-slate' },
}

const groupByRoot: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button', { name: 'By root' }))
}

export const RootGroups: Story = {
  args: {
    entries: examples,
    rootItems: [
      {
        ...examples[1],
        group: { kind: 'root', key: 'root:كتب', label: 'كتب', total: 1 },
      },
      { ...examples[0], group: { kind: 'no-root', key: 'no-root', total: 1 } },
      {
        ...examples[2],
        group: { kind: 'unavailable', key: 'unavailable', total: 1 },
      },
    ],
  },
  play: groupByRoot,
}

export const LoadingAnnotations: Story = {
  args: {
    entries: examples,
    rootItems: null,
  },
  play: groupByRoot,
}
