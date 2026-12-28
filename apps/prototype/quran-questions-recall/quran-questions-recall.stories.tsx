import type { Meta, StoryObj } from '@storybook/react-vite'
import QuranQuestionsRecallPage from './quran-questions-recall-page'
import { StudyQuestionList } from './study-question-list'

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
export const SignedOut: Story = {
  render: () => (
    <QuranQuestionsRecallPage
      getAccessToken={undefined}
      assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
    />
  ),
}
