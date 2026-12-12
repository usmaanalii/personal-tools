import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrototypeStoryLink } from '../src/app/prototype-story-link'

const meta = {
  title: 'Prototypes/Mushaf interaction lab',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: 'Highlight and clear individual words on a Mushaf page.',
      },
    },
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const OpenPrototype: Story = {
  render: () => <PrototypeStoryLink path="mushaf-interaction/" />,
}
