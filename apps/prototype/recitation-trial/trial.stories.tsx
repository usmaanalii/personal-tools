import type { Meta, StoryObj } from '@storybook/react-vite'
import { Trial } from './trial'
import type { recognition } from './recognition'
import rumble from '../tests/prototypes/quran/rumble.m4a?url'

const demo: typeof recognition = {
  installed: async () => false,
  checkDownload: async () => ({ bytes: 191078887, files: [] }),
  prepare: async () => {},
  remove: async () => {},
  analyse: async () => [
    {
      surah: 2,
      first: 260,
      last: 262,
      start: 1,
      end: 7,
      uncertainStart: false,
      uncertainEnd: true,
    },
  ],
}
const meta = {
  title: 'Quran/Recitation Trial',
  component: Trial,
  parameters: { layout: 'fullscreen' },
  args: { service: demo },
} satisfies Meta<typeof Trial>
export default meta
type Story = StoryObj<typeof meta>

export const Setup: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Check download size' }),
    )
    await canvas.findByRole('button', { name: /Download .*MB/ })
  },
}

const analyseMemo: NonNullable<Story['play']> = async ({
  canvas,
  userEvent,
}) => {
  const response = await fetch(rumble)
  if (!response.ok) throw new Error('Missing synthetic M4A')
  const file = new File([await response.blob()], 'Synthetic.m4a', {
    type: 'audio/mp4',
  })
  await userEvent.upload(canvas.getByLabelText('Choose M4A'), file)
  const audio = await canvas.findByLabelText('Original audio')
  if (audio instanceof HTMLAudioElement && !audio.readyState)
    await new Promise<void>((resolve, reject) => {
      audio.addEventListener('loadedmetadata', () => resolve(), { once: true })
      audio.addEventListener('error', reject, { once: true })
    })
  await userEvent.click(
    await canvas.findByRole('button', { name: 'Analyse memo' }),
  )
}

const ready = { ...demo, installed: async () => true }
export const Review: Story = { args: { service: ready }, play: analyseMemo }
export const NoMatch: Story = {
  args: { service: { ...ready, analyse: async () => [] } },
  play: analyseMemo,
}
export const Interrupted: Story = {
  args: {
    service: {
      ...ready,
      analyse: async () => {
        throw new Error('Example model failure')
      },
    },
  },
  play: analyseMemo,
}
