import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import '@scratch-pages/design-tokens/catalogue.css'
import { Button, IconButton } from './button'
import { icons } from './icon'

const meta = {
  title: 'Themes/Components/Icon button',
  id: 'controls-icon-button',
  component: IconButton,
  tags: ['autodocs'],
  argTypes: {
    icon: {
      options: Object.keys(icons),
      control: 'select',
      description: 'Action from the shared icon catalogue.',
    },
    label: {
      description: 'Action name for assistive technology and the browser hint.',
    },
    disabled: { description: 'Prevents activation.' },
    'aria-pressed': {
      description: 'Use a stable name and a pressed state for toggles.',
    },
  },
  args: { icon: 'search', label: 'Search chapters' },
} satisfies Meta<typeof IconButton>

export default meta
type Story = StoryObj<typeof meta>

export const Search: Story = {}
export const FirstPage: Story = {
  args: { icon: 'previous', label: 'Previous page', disabled: true },
}
export const Bookmarked: Story = {
  args: { icon: 'bookmark', label: 'Bookmark verse 1', 'aria-pressed': true },
}

function StudyActions() {
  const [favourite, setFavourite] = useState(false)

  return (
    <fieldset
      aria-label="Question actions"
      className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 border-t border-solid border-ui-border bg-ui-surface p-2"
    >
      <Button variant="ghost" size="compact" icon="add">
        Add follow-up
      </Button>

      <IconButton
        icon="favourite"
        label="Favourite"
        aria-pressed={favourite}
        onClick={() => setFavourite(!favourite)}
      />

      <IconButton icon="edit" label="Edit question" />
    </fieldset>
  )
}

export const QuietToolbar: Story = {
  render: () => <StudyActions />,
  parameters: {
    docs: {
      description: {
        story:
          'Toggle Favourite with Space. The filled star shows selection. Add follow-up keeps its label because the plus alone could mean a new question.',
      },
    },
  },
}

export const Slate: Story = {
  render: () => (
    <div data-theme="catalogue-slate">
      <StudyActions />
    </div>
  ),
}
