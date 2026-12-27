import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef, type ComponentProps } from 'react'
import { RecitationBook } from './recitation-book'
import { RecognitionLab } from './recognition-lab'

const meta = {
  title: 'Prototypes/Hifz Revision Planner',
  id: 'hifz-revision-planner',
  component: RecitationBook,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  argTypes: {
    initialView: {
      description: 'Opening view in the synthetic page 291 ledger.',
    },
    save: {
      control: false,
      description: 'Local callback for demonstrating the review save states.',
    },
  },
} satisfies Meta<typeof RecitationBook>

export default meta
type Story = StoryObj<typeof meta>

export const Today: Story = {}
export const Progression: Story = { args: { initialView: 'Progression' } }
export const NewPage: Story = { args: { initialView: 'New page' } }
export const ReviewMarks: Story = { args: { initialView: 'Review marks' } }
export const Practice: Story = { args: { initialView: 'Practice' } }
export const MistakeHistory: Story = {
  args: { initialView: 'Mistake history' },
}
export const Empty: Story = { args: { initialView: 'empty' } }
export const Saving: Story = {
  args: {
    initialView: 'Review marks',
    save: () => new Promise<void>(() => {}),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Confirm review' }),
    )
  },
}
function RecoverableReview(args: ComponentProps<typeof RecitationBook>) {
  const failed = useRef(false)

  async function save() {
    if (failed.current) return

    failed.current = true
    throw new Error('Simulated offline save')
  }

  return <RecitationBook {...args} save={save} />
}

export const FailedSave: Story = {
  args: { initialView: 'Review marks' },
  render: (args) => <RecoverableReview {...args} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Confirm review' }),
    )
  },
}
export const Completed: Story = { args: { initialView: 'Completed' } }

export const Recognition: Story = {
  render: () => <RecognitionLab />,
  tags: ['!autodocs'],
}
