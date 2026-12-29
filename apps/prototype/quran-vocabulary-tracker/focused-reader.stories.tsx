import { vocabularyTypeClassName } from './vocabulary-type'
import { within } from '@testing-library/dom'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  MushafPage,
  type MushafWordActivation,
} from '../src/features/mushaf/mushaf-page'
import { MushafFallback } from './mushaf-fallback'
import { AayahView } from './aayah-view'
import { ReaderLayout } from './reader-layout'
import { ReaderNavigation } from './reader-navigation'
import { PageCoverage } from './page-coverage'
import { ReaderTools } from './reader-tools'
import { useReadingControls } from '../src/features/mushaf/reading-controls'
import { WordDialog } from './word-dialog'

function FocusedReaderExample({
  controlsInitiallyOpen = false,
  showGloss = true,
  aayahInitiallyOpen = false,
  printUnavailable = false,
}: {
  readonly controlsInitiallyOpen?: boolean
  readonly showGloss?: boolean
  readonly aayahInitiallyOpen?: boolean
  readonly printUnavailable?: boolean
}) {
  const [page, setPage] = useState(19)
  const reading = useReadingControls('Vocabulary Tracker')
  const [aayah, setAayah] = useState(aayahInitiallyOpen || printUnavailable)
  const [controlsOpen, setControlsOpen] = useState(controlsInitiallyOpen)
  const [showHighlights, setShowHighlights] = useState(true)
  const [word, setWord] = useState<MushafWordActivation>()
  const controlsToggle = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    word?.trigger.scrollIntoView({ block: 'nearest' })
  }, [word])

  function closeControls() {
    setControlsOpen(false)
    controlsToggle.current?.focus({ preventScroll: true })
  }

  const meaning =
    showGloss && word?.ref === '2:126:30'
      ? 'the destination'
      : 'Meaning unavailable'

  return (
    <div className={`${vocabularyTypeClassName} flex h-dvh flex-col`}>
      <ReaderLayout
        onToggleControls={() => setControlsOpen((open) => !open)}
        notice={
          printUnavailable &&
          aayah && (
            <MushafFallback
              retry={async () => true}
              onRestore={() => setAayah(false)}
            />
          )
        }
        navigation={
          <ReaderNavigation
            onFind={closeControls}
            onClose={closeControls}
            showVocabulary
            page={page}
            onPageChange={setPage}
            controlsOpen={controlsOpen}
            controlsToggle={controlsToggle}
            onToggleControls={() => {
              setWord(undefined)
              setControlsOpen((open) => !open)
            }}
          />
        }
        tools={
          controlsOpen ? (
            <ReaderTools
              page={page}
              reading={reading}
              onClose={closeControls}
              aayahView={aayah}
              onChangeLayout={() => {
                setAayah((open) => !open)
                closeControls()
              }}
              highlights={{
                enabled: showHighlights,
                toggle: () => setShowHighlights((enabled) => !enabled),
              }}
              coverage={
                <PageCoverage
                  coverage={{
                    known: 8,
                    verified: 24,
                    percent: 33,
                    unverified: 0,
                  }}
                  unverified={0}
                />
              }
            />
          ) : (
            word && (
              <WordDialog
                selected={word}
                meaning={meaning}
                loadingWord={false}
                navigationError={null}
                onDismiss={() => {
                  word.trigger.focus({ preventScroll: true })
                  setWord(undefined)
                }}
                onPrevious={() => {}}
                onNext={() => {}}
                onRetryMeaning={() => {}}
              />
            )
          )
        }
      >
        {aayah ? (
          <AayahView
            words={[
              { ref: '2:126:29', text: 'وَبِئۡسَ', glyph: '' },
              { ref: '2:126:30', text: 'ٱلۡمَصِيرُ', glyph: '' },
            ]}
            selected={word?.ref}
            onWordActivate={setWord}
          />
        ) : (
          <MushafPage
            arrowKeyNavigation
            number={page}
            assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
            highlightedWords={word && [word.ref]}
            onWordActivate={(word) => {
              setControlsOpen(false)
              setWord(word)
            }}
          />
        )}
      </ReaderLayout>
    </div>
  )
}

const meta = {
  title: 'Prototypes/Quran Vocabulary Tracker/Focused reader',
  component: FocusedReaderExample,
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: {
        portrait: {
          name: 'Phone portrait',
          styles: { width: '390px', height: '844px' },
        },
        landscape: {
          name: 'Short landscape',
          styles: { width: '844px', height: '390px' },
        },
      },
    },
  },
} satisfies Meta<typeof FocusedReaderExample>

export default meta
type Story = StoryObj<typeof meta>

export const Reading: Story = {
  globals: { viewport: { value: 'portrait' } },
  play: async ({ canvas, userEvent }) => {
    const show = canvas.getByRole('button', { name: 'Show controls' })

    await userEvent.click(show)
    await userEvent.click(canvas.getByRole('button', { name: 'Read' }))
    if (show !== document.activeElement)
      throw new Error('Focus did not return to Show controls')
  },
}

export const ControlsOpen: Story = {
  args: { controlsInitiallyOpen: true },
  globals: { viewport: { value: 'portrait' } },
}

export const ReadingSettings: Story = {
  args: { controlsInitiallyOpen: true },
  globals: { viewport: { value: 'portrait' } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Page menu' }))
    const dialog = within(canvasElement.ownerDocument.body).getByRole(
      'dialog',
      { name: 'Menu' },
    )
    await userEvent.click(
      within(dialog).getByRole('button', { name: /Reading settings/ }),
    )

    if (!dialog.textContent?.includes('8 of 24 verified word occurrences')) {
      throw new Error('Reading settings did not display page coverage')
    }
  },
}

export const WordLookup: Story = {
  globals: { viewport: { value: 'landscape' } },
  play: async ({ canvas, userEvent }) => {
    const word = await canvas.findByRole('button', { name: 'ٱلۡمَصِيرُ' })

    word.scrollIntoView({ block: 'nearest' })
    await userEvent.click(word)
    await canvas.findByText('the destination')
  },
}

export const UnavailableLookup: Story = {
  args: { showGloss: false },
  globals: { viewport: { value: 'portrait' } },
  play: async ({ canvas, userEvent }) => {
    const word = await canvas.findByRole('button', { name: 'ٱلۡمَصِيرُ' })

    word.scrollIntoView({ block: 'nearest' })
    await userEvent.click(word)
    await canvas.findByText('Meaning unavailable')
  },
}

export const AayahWords: Story = {
  args: { aayahInitiallyOpen: true },
  globals: { viewport: { value: 'portrait' } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'ٱلۡمَصِيرُ' }))
    await canvas.findByText('the destination')
  },
}

export const PrintedPageUnavailable: Story = {
  args: { printUnavailable: true },
  globals: { viewport: { value: 'portrait' } },
}
