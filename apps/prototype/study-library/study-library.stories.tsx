import type { Meta, StoryObj } from '@storybook/react-vite'
import StudyLibraryPage from './study-library-page'
import { StudyQuestionList } from './study-question-list'

const meta = {
  title: 'Prototypes/Study Library',
  id: 'study-library',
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
    <StudyLibraryPage
      getAccessToken={undefined}
      assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
    />
  ),
}
