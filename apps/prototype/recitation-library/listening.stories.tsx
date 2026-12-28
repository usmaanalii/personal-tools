import type { Meta, StoryObj } from '@storybook/react-vite'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { Listening } from './listening'

const meta = {
  title: 'Quran/Recitation Library',
  component: Listening,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { chapters, initialRef: '' },
} satisfies Meta<typeof Listening>

export default meta
type Story = StoryObj<typeof meta>

export const Browse: Story = {}
export const ThreeRecordings: Story = { args: { initialRef: '2:255' } }
export const NoRecordings: Story = { args: { initialRef: '2:258' } }
export const ImportMemo: Story = {
  args: { initialRef: '2:253' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Add a recording' }),
    )
  },
}
export const InvalidReference: Story = { args: { initialRef: '2:287' } }
