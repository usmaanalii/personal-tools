import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef } from 'react'
import type { ReaderAuth } from '../src/app/reader-account'
import { Profile } from './profile'

const auth = {
  observeSession: () => () => {},
  signIn: async () => {},
  signOut: async () => {},
  deletion: {
    begin: async () => ({ status: 'sent', intent: 'sample' }),
    confirm: async () => 'deleted',
    cancel: async () => 'cancelled',
  },
  reading: {
    load: async () => ({
      edition: 'qul-1405h',
      layout: 'strict',
      sources: { translation: '20', tafsir: '16' },
    }),
    save: async () => {},
  },
} satisfies ReaderAuth

const meta = {
  title: 'Prototypes/Profile',
  component: Profile,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: { story: { inline: false, height: '860px' } },
  },
  args: {
    auth,
    session: {
      status: 'authenticated',
      identity: { id: 'reader', label: 'reader@example.test' },
    },
    returnHref: '#prototypes',
    returnLabel: 'Back to prototypes',
  },
  argTypes: {
    auth: {
      control: false,
      description:
        'Account actions and reading preferences. These examples use sample data.',
    },
    session: { description: 'Signed-in reader shown in the header.' },
    returnHref: { description: 'Destination after reviewing preferences.' },
    returnLabel: {
      description: 'Name of the link back to the originating tool.',
    },
  },
} satisfies Meta<typeof Profile>

export default meta
type Story = StoryObj<typeof meta>

export const Overview: Story = {}

export const ReadingLayout: Story = {
  args: { returnHref: '#reader', returnLabel: 'Return to reader' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Edit reading' }),
    )
    await userEvent.click(canvas.getByText('Adaptive'))
  },
}

export const RetrySources: Story = {
  render: function RetryProfile(args) {
    const offline = useRef(true)

    async function save() {
      if (!offline.current) return

      offline.current = false
      throw new Error('Offline')
    }

    return (
      <Profile
        {...args}
        auth={{ ...auth, reading: { ...auth.reading, save } }}
      />
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', {
        name: 'Edit translation and tafsir',
      }),
    )
    await userEvent.selectOptions(canvas.getByLabelText('Translation'), 'None')
    await userEvent.selectOptions(canvas.getByLabelText('Tafsir'), '925')
    await userEvent.click(canvas.getByRole('button', { name: 'Save changes' }))
    await canvas.findByRole('button', { name: 'Try again' })
  },
}
