import type { Meta, StoryObj } from '@storybook/react-vite'
import { PageCoverage } from './page-coverage'

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Page coverage',
  component: PageCoverage,
} satisfies Meta<typeof PageCoverage>

export default meta
type Story = StoryObj<typeof meta>

export const Zero: Story = {
  args: {
    coverage: { percent: 0, known: 0, verified: 24, unverified: 0 },
    unverified: 0,
  },
}
export const Partial: Story = {
  args: {
    coverage: { percent: 60, known: 60, verified: 90, unverified: 10 },
    unverified: 10,
  },
}
export const Full: Story = {
  args: {
    coverage: { percent: 100, known: 24, verified: 24, unverified: 0 },
    unverified: 0,
  },
}
export const Unavailable: Story = {
  args: { coverage: undefined, unverified: 2 },
}

export const RequestFailure: Story = {
  args: { coverage: undefined, unverified: 0, onRetry: () => {} },
}
