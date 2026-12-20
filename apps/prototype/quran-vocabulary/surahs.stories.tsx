import '@scratch-pages/design-tokens/catalogue.css'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { ChapterBrowser, ChapterRequestStatus } from '../quran/chapter-browser'
import { ChapterLink } from '../quran/chapter-list'
import { chapters } from '../quran/quran-fixtures.test-data'

const meta = {
  title: 'Prototypes/Quran vocabulary/Chapter browsing',
  component: ChapterBrowser,
  parameters: { layout: 'centered' },
  args: { total: chapters.length, search: null },
  decorators: [
    (Story) => (
      <main className="w-full max-w-2xl bg-ui-background p-4 font-ui-body text-ui-foreground">
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof ChapterBrowser>

export default meta
type Story = StoryObj<typeof meta>

export const Chapters: Story = {
  args: {
    children: chapters.map((chapter) => (
      <ChapterLink key={chapter.id} chapter={chapter} href="#" />
    )),
  },
}

export const Loading: Story = {
  args: { children: <ChapterRequestStatus message="Loading chapters…" /> },
}

export const Failure: Story = {
  args: {
    children: (
      <ChapterRequestStatus
        message="Could not load chapters."
        failed
        onRetry={() => {}}
      />
    ),
  },
}

export const Slate: Story = {
  args: {
    children: (
      <div data-theme="catalogue-slate">
        {chapters.map((chapter) => (
          <ChapterLink key={chapter.id} chapter={chapter} href="#" />
        ))}
      </div>
    ),
  },
}
