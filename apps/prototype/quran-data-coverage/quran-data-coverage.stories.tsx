import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrototypeStoryLink } from '../src/app/prototype-story-link'

const meta = {
  title: 'Prototypes/Qur’an data coverage',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: 'Compare corpus, dictionary and provider coverage.',
      },
    },
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const OpenPrototype: Story = {
  render: () => <PrototypeStoryLink path="quran-data-coverage/" />,
}
