import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrototypeStoryLink } from '../src/app/prototype-story-link'

const meta = {
  title: 'Prototypes/Supabase API demo',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Send a request to the public Supabase Edge Function and inspect its response.',
      },
    },
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const OpenPrototype: Story = {
  render: () => <PrototypeStoryLink path="supabase/" />,
}
