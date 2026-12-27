import { vocabularyTypeClassName } from './vocabulary-type'
import '@scratch-pages/design-tokens/catalogue.css'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { ChapterIndex } from './surahs/surahs'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Chapter browsing',
  component: ChapterIndex,
  parameters: { layout: 'centered' },
  args: { retry: () => {} },
  decorators: [
    (Story) => (
      <main
        className={`${vocabularyTypeClassName} w-full max-w-2xl bg-ui-background p-4 text-ui-foreground`}
      >
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof ChapterIndex>

export default meta
type Story = StoryObj<typeof meta>

export const Chapters: Story = {
  args: { state: { status: 'ready', chapters } },
}

export const Filtered: Story = {
  ...Chapters,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('searchbox', { name: 'Search chapters' }),
      'Al-Baqarah',
    )
    await canvas.findByRole('link', { name: /Al-Baqarah/ })
  },
}

export const Loading: Story = { args: { state: { status: 'loading' } } }

export const NoMatchingSurahs: Story = {
  ...Chapters,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('searchbox', { name: 'Search chapters' }),
      '999',
    )
  },
}

export const Failure: Story = {
  args: { state: { status: 'error', message: 'Could not load chapters.' } },
}

export const Slate: Story = {
  ...Chapters,
  decorators: [
    (Story) => (
      <div data-theme="catalogue-slate">
        <Story />
      </div>
    ),
  ],
}
