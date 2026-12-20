import '@scratch-pages/design-tokens/catalogue.css'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { LibraryResults } from './library/library-results'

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
] satisfies readonly VocabularyLibraryEntry[]

const meta = {
  title: 'Prototypes/Quran vocabulary/Learned vocabulary',
  component: LibraryResults,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  argTypes: {
    entries: {
      description: 'Confirmed words with their original learning context.',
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
} satisfies Meta<typeof LibraryResults>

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
  await userEvent.click(canvas.getByText('Sort and filter'))
  await userEvent.selectOptions(
    canvas.getByRole('combobox', { name: 'Group by' }),
    'root',
  )
}

export const RootGroups: Story = {
  args: {
    entries: examples,
    readGrammar: async ({ chapter, position }) => {
      if (position === 7) return { status: 'temporarily_unavailable' }
      if (chapter === 1) return { status: 'unavailable' }

      return {
        status: 'available',
        segments: [
          {
            kind: 'stem',
            arabic: 'ٱلْكِتَٰب',
            partOfSpeech: 'Noun',
            root: 'كتب',
            lemma: 'كِتَاب',
            features: [],
          },
        ],
      }
    },
  },
  play: groupByRoot,
}

export const LoadingAnnotations: Story = {
  args: {
    entries: examples,
    readGrammar: (_, signal) =>
      new Promise((resolve) => {
        signal.addEventListener(
          'abort',
          () => resolve({ status: 'temporarily_unavailable' }),
          { once: true },
        )
      }),
  },
  play: groupByRoot,
}
