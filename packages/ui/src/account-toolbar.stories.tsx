import type { Meta, StoryObj } from '@storybook/react-vite'
import { AccountLink, AccountToolbar, ProfileLink } from './account-toolbar'

const meta = {
  title: 'Themes/Components/AccountToolbar',
  component: AccountToolbar,
  tags: ['autodocs'],
  argTypes: {
    homeHref: { description: 'Destination for the application home link.' },
    children: { description: 'Account action supplied by the application.' },
  },
} satisfies Meta<typeof AccountToolbar>

export default meta
type Story = StoryObj<typeof meta>

export const Guest: Story = {
  args: {
    homeHref: '#home',
    children: <AccountLink href="#sign-in">Sign in</AccountLink>,
  },
}

export const GuestOnNarrowScreen: Story = {
  ...Guest,
  decorators: [
    (Story) => (
      <div className="w-full max-w-80">
        <Story />
      </div>
    ),
  ],
}

export const Authenticated: Story = {
  args: {
    homeHref: '#home',
    children: <ProfileLink href="#profile" identityLabel="Reader" />,
  },
}

export const ResolvingSession: Story = {
  args: { homeHref: '#home' },
}

export const LongActionOnNarrowScreen: Story = {
  ...GuestOnNarrowScreen,
  args: {
    homeHref: '#home',
    children: (
      <AccountLink href="#profile" variant="outline">
        Profile and account configuration
      </AccountLink>
    ),
  },
}
