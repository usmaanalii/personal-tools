import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrototypeStoryLink } from '../src/app/prototype-story-link'

const meta = {
  title: 'Prototypes/Mushaf layout lab',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Read a Mushaf page and switch between Tarteel / QUL and Quran.com.',
      },
    },
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const OpenPrototype: Story = {
  render: () => <PrototypeStoryLink path="mushaf/" />,
}
