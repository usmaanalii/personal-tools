import type { Meta, StoryObj } from '@storybook/react-vite'
import { Sources } from './sources'

const meta = {
  title: 'Themes/Components/QUL sources',
  component: Sources,
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-md bg-ui-surface p-4 font-ui-body text-ui-foreground">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Sources>

export default meta
export const Catalogue: StoryObj<typeof meta> = {}
