import type { Meta, StoryObj } from '@storybook/react-vite'
import { PrototypeHome } from './prototype-home'

const meta = {
  title: 'Prototypes/Navigation',
  id: 'playground-navigation',
  component: PrototypeHome,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PrototypeHome>

export default meta
type Story = StoryObj<typeof meta>

export const Home: Story = {}
