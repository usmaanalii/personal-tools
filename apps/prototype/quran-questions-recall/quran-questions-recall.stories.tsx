import type { Meta, StoryObj } from '@storybook/react-vite'
import QuranQuestionsRecallPage from './quran-questions-recall-page'
import { StudyQuestionList } from './study-question-list'
import { ComparisonAnswer, ComparisonPreview } from './comparison-answer'
import {
  comparisonSchema,
  type SavedComparison,
} from '../src/features/study/qaf-comparison'
import sample from './test-utils/comparison.json'

const meta = {
  title: 'Prototypes/Quran Questions & Recall',
  id: 'quran-questions-recall',
  component: StudyQuestionList,
  tags: ['autodocs'],
  args: {
    library: true,
    headingRef: null,
    questions: undefined,
    failed: false,
    onOpen: () => {},
  },
} satisfies Meta<typeof StudyQuestionList>

export default meta
type Story = StoryObj<typeof meta>

export const Loading: Story = {}
export const Empty: Story = { args: { questions: [] } }
export const Failure: Story = { args: { failed: true } }

const comparison: SavedComparison = {
  entry: comparisonSchema.parse(sample),
  original: JSON.stringify(sample, null, 2),
  matches: [
    {
      left: {
        text: 'وَٱدۡخُلُواْ ٱلۡبَابَ سُجَّدٗا',
        start: '2:58:11',
        end: '2:58:13',
        page: 9,
      },
      right: {
        text: 'وَقُولُواْ حِطَّةٞ وَٱدۡخُلُواْ',
        start: '7:161:11',
        end: '7:161:13',
        page: 171,
      },
    },
    {
      left: { text: 'رَغَدٗا', start: '2:58:10', end: '2:58:10', page: 9 },
      right: null,
    },
  ],
}

export const ComparisonImport: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <div className="mx-auto max-w-xl rounded-ui-card border border-ui-border bg-ui-surface p-4 font-ui-body text-ui-foreground">
      <ComparisonPreview comparison={comparison} heading={null} />
    </div>
  ),
}

export const ComparisonEvidence: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <div className="mx-auto max-w-xl rounded-ui-card border border-ui-border bg-ui-surface p-4 font-ui-body text-ui-foreground">
      <ComparisonAnswer comparison={comparison} />
    </div>
  ),
}

export const SignedOut: Story = {
  render: () => (
    <QuranQuestionsRecallPage
      getAccessToken={undefined}
      assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
    />
  ),
}
