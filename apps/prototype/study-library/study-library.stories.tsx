import type { Meta, StoryObj } from '@storybook/react-vite'
import './study-library.css'
import { FixtureGallery } from './fixture-gallery'
import { StudyLibrary } from './study-library'

const meta = {
  title: 'Prototypes/Study Library',
  id: 'study-library',
  component: StudyLibrary,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    assetBaseUrl: import.meta.env.STORYBOOK_QUL_ASSETS,
    concept: 'modern',
  },
  argTypes: {
    assetBaseUrl: {
      control: false,
      description: 'Bundled QUL page and font directory.',
    },
    concept: {
      control: false,
      description: 'Proposed navigation and page cue layout.',
    },
  },
} satisfies Meta<typeof StudyLibrary>

export default meta
type Story = StoryObj<typeof meta>

export const Fixtures: Story = { render: () => <FixtureGallery /> }
export const ModernMinimal: Story = {}
export const ClassicalStudy: Story = { args: { concept: 'classical' } }
export const ConnectedKnowledge: Story = { args: { concept: 'connected' } }

export const Loading: Story = { args: { initialLookup: 'loading' } }
export const Empty: Story = { args: { initialLookup: 'empty' } }
export const FailureAndRetry: Story = { args: { initialLookup: 'failure' } }
export const SignedOut: Story = { args: { initialLookup: 'signed-out' } }
