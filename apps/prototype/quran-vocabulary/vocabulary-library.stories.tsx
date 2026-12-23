import './vocabulary-type.css'
import '@scratch-pages/design-tokens/catalogue.css'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { VocabularyLibrarySearchPage } from '@scratch-pages/api-contracts/quran-vocabulary'
import { type ComponentProps, useState } from 'react'
import {
  LibraryFeedback,
  LibraryGuest,
  LibraryLoadFailure,
  LibraryPagination,
} from './library/library-feedback'
import { OccurrenceReturn } from './library/occurrence-return'
import { LibraryResults } from './library/library-results'
import { LibraryLayout } from './library/library-layout'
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
  readonly loading?: boolean
  readonly totalLearned?: number
  readonly hasUnavailableAnnotations?: boolean
  readonly rootItems?: VocabularyLibrarySearchPage['items'] | null
}

function LibraryStory({
  entries,
  rootItems,
  loading = false,
  totalLearned = entries.length,
  hasUnavailableAnnotations = false,
  children,
  ...actions
}: LibraryStoryProps) {
  const searchControls = useLibrarySearch()
  const rootGrouping = searchControls.search.group === 'root'
  const items = loading
    ? undefined
    : rootGrouping && rootItems !== undefined
      ? (rootItems ?? undefined)
      : entries
  const page = {
    items: entries,
    chapters: entries.length ? [1, 2] : [],
    totalLearned,
    nextCursor: null,
    hasUnavailableAnnotations,
  }

  return (
    <LibraryResults
      items={items}
      page={loading ? undefined : page}
      loading={!items}
      searchControls={searchControls}
      {...actions}
    >
      {children}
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
      <div data-theme={parameters.theme}>
        <LibraryLayout>
          <Story />
        </LibraryLayout>
      </div>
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

export const NoMatches: Story = {
  args: { entries: [], totalLearned: examples.length },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('searchbox', { name: 'Search learned words' }),
      'patience',
    )
    await canvas.findByText('No words match your search or filters.')
  },
}

export const LoadFailure: Story = {
  args: { entries: [] },
  render: () => <LibraryLoadFailure onRetry={() => {}} />,
}

export const GrammarSourceFailure: Story = {
  args: { entries: [] },
  render: () => (
    <LibraryLoadFailure onRetry={() => {}} onUseAlternate={() => {}} />
  ),
}

export const SavingRemoval: Story = {
  args: {
    entries: examples,
    pending: true,
    children: <LibraryFeedback status="" error="" pending />,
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

export const Guest: Story = {
  args: { entries: [] },
  render: () => <LibraryGuest signInHref="#sign-in" />,
}

function RemovalJourney({ failFirst }: { readonly failFirst: boolean }) {
  const [removed, setRemoved] =
    useState<VocabularyLibrarySearchPage['items'][number]>()
  const [failed, setFailed] = useState(false)
  const entries = examples.filter(
    (entry) => entry.occurrence !== removed?.occurrence,
  )

  return (
    <LibraryStory
      entries={entries}
      pending={false}
      onRemove={(entry) => {
        if (failFirst && !failed) {
          setFailed(true)
          return
        }

        setFailed(false)
        setRemoved(
          examples.find((item) => item.occurrence === entry.occurrence),
        )
      }}
    >
      <LibraryFeedback
        status={removed ? 'Removed from known words' : ''}
        error={failed ? 'Could not remove this word. Try again.' : ''}
        pending={false}
        onUndo={removed ? () => setRemoved(undefined) : undefined}
      />
    </LibraryStory>
  )
}

export const RemovalFailure: Story = {
  args: { entries: examples },
  render: () => <RemovalJourney failFirst />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: /Remove from known words: All praise/,
      }),
    )
    await canvas.findByRole('alert')
  },
}

export const RemoveAndUndo: Story = {
  args: { entries: examples },
  render: () => <RemovalJourney failFirst={false} />,
  play: async ({ canvas, userEvent }) => {
    const remove = canvas.getByRole('button', {
      name: /Remove from known words: All praise/,
    })

    await userEvent.click(remove)
    await userEvent.click(canvas.getByRole('button', { name: 'Undo removal' }))
    await canvas.findByRole('button', {
      name: /Remove from known words: All praise/,
    })
  },
}

function PaginationExample({
  loading = false,
}: {
  readonly loading?: boolean
}) {
  const [failed, setFailed] = useState(!loading)
  const entries = failed || loading ? examples.slice(0, 2) : examples

  return (
    <div className="grid gap-3">
      <LibraryStory entries={entries} pending={false} onRemove={() => {}} />
      {(failed || loading) && (
        <LibraryPagination
          loading={loading}
          failed={failed}
          onLoadMore={() => setFailed(false)}
        />
      )}
    </div>
  )
}

export const LoadingMore: Story = {
  args: { entries: examples },
  render: () => <PaginationExample loading />,
}

export const PaginationFailure: Story = {
  args: { entries: examples },
  render: () => <PaginationExample />,
}

export const RetriedPagination: Story = {
  ...PaginationFailure,
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole('alert')
    await userEvent.click(
      canvas.getByRole('button', { name: 'Retry loading more words' }),
    )
    await canvas.findByText(examples[2].meaning)
  },
}

export const UnavailableOrigin: Story = {
  args: { entries: [examples[0]] },
  render: (args) => (
    <>
      <LibraryStory {...args} />
      <OccurrenceReturn unavailable />
    </>
  ),
}

export const LoadingLibrary: Story = { args: { entries: [], loading: true } }
