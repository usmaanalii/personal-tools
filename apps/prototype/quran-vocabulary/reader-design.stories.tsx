import type { Meta, StoryObj } from '@storybook/react-vite'
import { ReaderDesign } from './reader-design'

const meta = {
  id: 'quran-vocabulary-reader-design',
  title: 'Prototypes/Quran vocabulary/Reader redesign',
  component: ReaderDesign,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Interactive design studies using two real QUL Mushaf pages and local sample meanings and search results. Changes to learned words reset when the story reloads.',
      },
    },
  },
  args: { navigation: 'reader' },
  argTypes: {
    navigation: {
      description:
        'Reader controls or persistent Read, Find and Words navigation.',
    },
    keyboardPreview: {
      description: 'Reserve space for a simulated on-screen keyboard in Find.',
    },
  },
} satisfies Meta<typeof ReaderDesign>

export default meta
type Story = StoryObj<typeof meta>

export const ReaderFirst: Story = {
  name: 'A · Reader first',
}

export const PersistentNavigation: Story = {
  name: 'B · Persistent navigation',
  args: { navigation: 'destinations' },
}

export const WordPanel: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'بِسۡمِ' }))
  },
}

export const FindWithKeyboard: Story = {
  args: { keyboardPreview: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'بِسۡمِ' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Search Quran' }))
    await userEvent.type(canvas.getByRole('searchbox'), '1:3')
  },
}

export const ChapterIndex: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Browse from Al-Fatihah' }),
    )
  },
}

export const ArabicFirstLibrary: Story = {
  args: { navigation: 'destinations' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Words' }))
    await userEvent.click(canvas.getByRole('button', { name: 'By root' }))
  },
}
