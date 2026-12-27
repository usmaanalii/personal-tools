import type { Meta, StoryObj } from '@storybook/react-vite'
import { VocabularySignIn } from './vocabulary-sign-in'

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Sign in',
  component: VocabularySignIn,
  parameters: { layout: 'fullscreen' },
  args: {
    title: 'Sign in to track words',
    session: { status: 'guest' },
    auth: {
      observeSession: () => () => {},
      signIn: async () => {},
      signOut: async () => {},
      requestEmailLink: async () => 'accepted',
    },
    returnHref: '#word',
    returnLabel: 'Back to the word',
    context: (
      <section
        aria-label="Word you were reading"
        className="rounded-ui-card bg-[#edf3ea] p-4"
      >
        <p className="m-0 font-semibold">Al-Fātiḥah · 1:3</p>

        <p className="m-0 text-xl" lang="ar" dir="rtl">
          ٱلرَّحۡمَٰنِ
        </p>
      </section>
    ),
  },
} satisfies Meta<typeof VocabularySignIn>

export default meta
type Story = StoryObj<typeof meta>

export const FromWord: Story = {}

export const CheckEmail: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Email address' }),
      'reader@example.com',
    )
    await userEvent.click(
      canvas.getByRole('button', { name: 'Send sign-in link' }),
    )
    await canvas.findByRole('heading', { name: 'Check your email' })
  },
}

export const InvalidEmail: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Email address' }),
      'reader@',
    )
    await userEvent.click(
      canvas.getByRole('button', { name: 'Send sign-in link' }),
    )
    await canvas.findByRole('alert')
  },
}

export const ExpiredEmailLink: Story = {
  args: {
    auth: {
      ...meta.args.auth,
      callback: Promise.resolve('link-expired' as const),
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByRole('alert')
  },
}

export const SessionExpired: Story = { args: { title: 'Sign in again' } }

export const FromLibrary: Story = {
  args: { context: undefined, returnLabel: 'Back to Vocabulary' },
}
