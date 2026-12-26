import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon, icons } from './icon'

const meta = {
  title: 'Themes/Foundations/Iconography',
  id: 'foundations-iconography',
  component: Icon,
  tags: ['autodocs'],
  args: { name: 'search' },
  argTypes: {
    name: {
      options: Object.keys(icons),
      control: 'select',
      description: 'Use the same symbol for the same action across apps.',
    },
    filled: { description: 'Fill a selected bookmark or favourite.' },
  },
} satisfies Meta<typeof Icon>

export default meta
type Story = StoryObj<typeof meta>

export const Catalogue: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <main className="mx-auto max-w-4xl bg-ui-surface p-5 font-ui-body text-ui-foreground">
      <h1 className="mt-0 text-2xl">Iconography</h1>

      <p className="max-w-prose leading-relaxed">
        Use a 20px symbol inside a 44px target. Chevrons step through items.
        Arrows return to a destination or move forward. Keep a label when the
        action needs context.
      </p>

      <ul className="grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
        {Object.entries(icons).map(([name, Glyph]) => (
          <li
            key={name}
            className="flex min-h-14 items-center gap-3 rounded-ui-control bg-ui-background px-3 text-sm"
          >
            <Glyph aria-hidden="true" size={20} />

            {name}
          </li>
        ))}
      </ul>
    </main>
  ),
}

export const SingleIcon: Story = {}
