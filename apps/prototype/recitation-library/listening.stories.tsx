import type { Meta, StoryObj } from '@storybook/react-vite'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { Listening } from './listening'
import { getMemoId, loadMemos, saveMemo } from './memos'
import rumble from '../tests/prototypes/quran/rumble.m4a?url'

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
export const Words: Story = {
  args: {
    search: async ({ query }) => {
      const results =
        query === 'kursi'
          ? [
              {
                chapter: 2,
                chapterName: 'Al-Baqarah',
                verse: 255,
                arabic: 'إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ',
                translation:
                  'His throne encompasses the heavens and the earth.',
                translationName: 'Illustrative excerpt for Storybook',
              },
            ]
          : []

      return {
        status: 'ready',
        results,
        matchingAyahs: results.length,
        nextPage: null,
        coverage: 'complete',
      }
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Search by reference' }),
      'kursi{Enter}',
    )
    await canvas.findByRole('button', { name: /2:255/ })
  },
}

export const Reciters: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Reciters' }))
    await userEvent.click(
      canvas.getByRole('button', { name: 'Sample A 1 recording' }),
    )
  },
}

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

export const Cleanup: Story = {
  args: { initialRef: '2:264' },
  loaders: [
    async () => {
      const [response, originals] = await Promise.all([
        fetch(rumble),
        loadMemos(chapters),
      ])

      if (!response.ok) throw new Error('Missing synthetic audio')

      const file = new File([await response.blob()], 'rumble.m4a', {
        type: 'audio/mp4',
      })
      const id = await getMemoId(file)

      if (!originals.some((item) => item.memo.id === id)) {
        await saveMemo(
          {
            id,
            version: 1,
            reciter: 'Synthetic tones',
            date: '',
            place: '',
            passages: [1, 7].map((seconds) => ({
              surah: 2,
              first: 264,
              last: 264,
              seconds,
            })),
          },
          file,
        )
      }

      return {}
    },
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', {
        name: /^(Clean up audio|Edit cleanup)$/,
      }),
    )
  },
}
