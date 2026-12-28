import type { Meta, StoryObj } from '@storybook/react-vite'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import { DigitalKhattReader } from './reader'

const meta = {
  title: 'Prototypes/DigitalKhatt',
  component: DigitalKhattReader,
  parameters: { layout: 'fullscreen' },
  args: {
    source: createQulSource(import.meta.env.STORYBOOK_QUL_ASSETS),
    initialPage: 3,
  },
  argTypes: { source: { control: false } },
} satisfies Meta<typeof DigitalKhattReader>

export default meta
type Story = StoryObj<typeof meta>

export const Strict: Story = {}
export const Adaptive: Story = { args: { initialMode: 'Adaptive' } }
export const Compare: Story = { args: { initialMode: 'Compare' } }
