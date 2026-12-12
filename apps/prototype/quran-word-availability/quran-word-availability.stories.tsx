import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrototypeStoryLink } from '../src/app/prototype-story-link'

const meta = {
  title: 'Prototypes/Quran word availability',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Inspect which sources provide data for words in sample verses.',
      },
    },
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const OpenPrototype: Story = {
  render: () => <PrototypeStoryLink path="quran-word-availability/" />,
}
