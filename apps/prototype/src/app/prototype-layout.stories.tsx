import type { Meta, StoryObj } from '@storybook/react-vite'
import { RecitationBook } from '../../hifz-revision-planner/recitation-book'
import { SearchPage } from '../../quran-vocabulary-tracker/search/search'
import { SearchPanel } from '@prototype/src/features/quran/search/search-panel'
import { guestSession, PrototypeLayout } from './prototype-layout'

const meta = {
  title: 'Prototypes/Layout/Page menu',
  id: 'prototype-page-menu',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: {
        narrow: {
          name: 'Narrow phone',
          styles: { width: '320px', height: '720px' },
        },
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
        widePhone: {
          name: 'Wide phone',
          styles: { width: '430px', height: '932px' },
        },
        desktop: {
          name: 'Desktop',
          styles: { width: '1280px', height: '800px' },
        },
      },
    },
  },
  render: () => (
    <PrototypeLayout session={guestSession}>
      <SearchPage>
        <SearchPanel queryDirection="auto" onOpenVerse={() => {}} />
      </SearchPage>
    </PrototypeLayout>
  ),
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const openMenu: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button', { name: 'Page menu' }))
}

export const Closed: Story = { globals: { viewport: { value: 'narrow' } } }
export const Guest: Story = {
  globals: { viewport: { value: 'phone' } },
  play: openMenu,
}
export const Profile: Story = {
  globals: { viewport: { value: 'phone' } },
  render: () => (
    <PrototypeLayout
      session={{
        status: 'authenticated',
        identity: { id: 'reader', label: 'Samira Reader' },
      }}
    >
      <RecitationBook />
    </PrototypeLayout>
  ),
  play: openMenu,
}
export const Loading: Story = {
  globals: { viewport: { value: 'widePhone' } },
  render: () => (
    <PrototypeLayout session={undefined}>
      <RecitationBook />
    </PrototypeLayout>
  ),
  play: openMenu,
}
export const Desktop: Story = {
  globals: { viewport: { value: 'desktop' } },
  play: openMenu,
}
