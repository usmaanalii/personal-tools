import {
  AccountLink,
  AccountToolbar,
  Button,
  IconButton,
} from '@scratch-pages/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useId, useLayoutEffect, useState } from 'react'
import { MushafPage, pageCount, type WordReference } from './mushaf-page'

import {
  createFoundationStorySource,
  fixturePages,
} from './quran-foundation-story-fixture'

const assetBaseUrl: string = import.meta.env.STORYBOOK_QUL_ASSETS
const meta = {
  title: 'Themes/Components/MushafPage',
  id: 'playground-mushaf',
  component: MushafPage,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { number: 3, assetBaseUrl },
  argTypes: {
    number: {
      description: 'One-based page number supported by the selected source.',
      control: { type: 'number', min: 1, max: pageCount, step: 1 },
    },
    source: {
      description:
        'Defaults to QUL (1421H). Use createQuranFoundationSource for the independent 1441H edition. The source provides its page count and owns asset verification.',
      control: false,
    },
    onRetry: {
      description:
        'Optional callback for moving focus to a surrounding control when retry starts.',
      control: false,
    },
    assetBaseUrl: {
      description:
        'Optional URL to a directory of matching QUL JSON and WOFF2 pairs. The URL ends in a slash.',
      control: false,
    },
    highlightedWords: {
      description: 'Controlled list of one-based surah:ayah:word references.',
      control: 'object',
    },
    onWordActivate: {
      description:
        'Enables native word buttons and receives readable Arabic, the reference, the triggering button, and keyboard activation.',
      control: false,
    },
    onPageSwipe: {
      description:
        'Called on a horizontal reading swipe, including at page boundaries.',
      control: false,
    },
    children: {
      description:
        'Optional content behind the reading lines, such as a page-background button.',
      control: false,
    },
  },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-4xl font-ui-body text-ui-foreground">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MushafPage>

export default meta
type Story = StoryObj<typeof meta>

export const StandardPage: Story = {
  render: (args) => (
    <div className="mx-auto max-w-96">
      <MushafPage {...args} />
    </div>
  ),
}

export const OpeningPages: Story = {
  render: () => (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-4">
      <MushafPage number={1} assetBaseUrl={assetBaseUrl} />
      <MushafPage number={2} assetBaseUrl={assetBaseUrl} />
    </div>
  ),
}

function ReadingWithToolbar({
  initiallyRevealed,
}: {
  readonly initiallyRevealed: boolean
}) {
  const [revealed, setRevealed] = useState(initiallyRevealed)

  return (
    <div className="relative mx-auto max-w-96">
      {revealed && (
        <div className="absolute inset-x-0 top-0 z-10 border border-ui-border bg-ui-surface">
          <AccountToolbar homeHref="#home">
            <AccountLink href="#sign-in">Sign in</AccountLink>
          </AccountToolbar>
          <IconButton
            icon="close"
            label="Close page controls"
            onClick={() => setRevealed(false)}
          />
        </div>
      )}
      <MushafPage number={19} assetBaseUrl={assetBaseUrl}>
        <button
          type="button"
          aria-expanded={revealed}
          aria-label={revealed ? 'Hide page controls' : 'Show page controls'}
          className="absolute inset-0 w-full cursor-pointer border-0 bg-transparent focus-visible:outline-3 focus-visible:outline-ui-focus"
          onClick={() => setRevealed(!revealed)}
        >
          {!revealed && (
            <span className="absolute right-[4%] bottom-[1cqi] text-xs text-ui-muted">
              Show page controls
            </span>
          )}
        </button>
      </MushafPage>
    </div>
  )
}

export const ReadingControlsHidden: Story = {
  render: () => <ReadingWithToolbar initiallyRevealed={false} />,
}

export const ReadingControlsRevealed: Story = {
  render: () => <ReadingWithToolbar initiallyRevealed />,
}

export const ControlledHighlights: Story = {
  args: { number: 1 },
  render: function ControlledHighlightsStory(args) {
    const [words, setWords] = useState<readonly WordReference[]>([])

    return (
      <div className="mx-auto grid max-w-96 gap-3">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setWords(['1:1:1', '1:1:2'])}>
            Highlight first two words of Al-Fātiḥah
          </Button>
          <Button
            icon="reset"
            variant="ghost"
            size="compact"
            onClick={() => setWords([])}
          >
            Clear highlights
          </Button>
        </div>
        <MushafPage
          {...args}
          highlightedWords={words}
          onWordActivate={({ ref }) =>
            setWords((previous) =>
              previous.includes(ref)
                ? previous.filter((word) => word !== ref)
                : [...previous, ref],
            )
          }
        />
      </div>
    )
  },
}

export const EmbeddedReaders: Story = {
  args: { number: 302 },
  render: function EmbeddedReadersStory(args) {
    const [matching, setMatching] = useState(true)

    return (
      <div className="grid gap-4">
        <Button
          className="justify-self-start"
          variant="outline"
          onClick={() => setMatching(!matching)}
        >
          {matching ? 'Remove matching page' : 'Add matching page'}
        </Button>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] items-start gap-4">
          <section aria-label="Reader" className="min-w-0">
            <MushafPage {...args} />
          </section>
          {matching && (
            <section aria-label="Matching page" className="min-w-0 max-w-56">
              <MushafPage {...args} />
            </section>
          )}
          <section aria-label="Final page" className="min-w-0">
            <MushafPage number={pageCount} assetBaseUrl={assetBaseUrl} />
          </section>
        </div>
      </div>
    )
  },
}

function AssetState({ number, failure }: { number: number; failure: boolean }) {
  const id = useId()
  const demoDirectory = new URL(
    `qul-demo-${encodeURIComponent(id)}/`,
    document.baseURI,
  ).href
  const [gate] = useState(() => Promise.withResolvers<void>())
  const [restored, setRestored] = useState(false)

  useLayoutEffect(() => {
    const originalFetch = window.fetch
    const realDirectory = new URL(assetBaseUrl, document.baseURI)
    let available = false
    void gate.promise.then(() => {
      available = true
    })

    // Only the demo directory is intercepted. The real page/font pair still goes through the loader.
    window.fetch = async (input, init) => {
      if (!(input instanceof URL) || !input.href.startsWith(demoDirectory)) {
        return originalFetch(input, init)
      }

      if (failure && !available) return new Response(null, { status: 503 })

      await gate.promise
      const asset = new URL(
        input.href.slice(demoDirectory.length),
        realDirectory,
      )
      return originalFetch(asset, init)
    }

    return () => {
      gate.resolve()
      window.fetch = originalFetch
    }
  }, [demoDirectory, failure, gate])

  return (
    <div className="mx-auto grid max-w-96 gap-3">
      <Button
        variant="outline"
        disabled={restored}
        onClick={() => {
          gate.resolve()
          setRestored(true)
        }}
      >
        {failure ? 'Restore asset source' : 'Finish loading'}
      </Button>
      <MushafPage number={number} assetBaseUrl={demoDirectory} />
    </div>
  )
}

export const Loading: Story = {
  tags: ['!autodocs'],
  render: ({ number }) => <AssetState number={number} failure={false} />,
}

export const AssetFailure: Story = {
  tags: ['!autodocs'],
  render: ({ number }) => <AssetState number={number} failure />,
}

export const FoundationAndQul: Story = {
  name: 'Foundation adapter fixture and QUL',
  args: { number: 1 },
  argTypes: {
    number: { control: 'select', options: fixturePages },
  },
  render: function FoundationAndQulStory({ number }) {
    const [source] = useState(() => createFoundationStorySource(assetBaseUrl))

    return (
      <>
        <p className="mb-4 max-w-prose">
          The Foundation adapter uses synthetic responses and permitted QUL
          fonts in this example. The right-hand reader shows the QUL edition.
        </p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-start gap-4">
          <FoundationFixtureReader
            key={number}
            number={number}
            source={source}
          />
          <section aria-label="QUL reader" className="min-w-0">
            <MushafPage number={number} assetBaseUrl={assetBaseUrl} />
          </section>
        </div>
      </>
    )
  },
}

function FoundationFixtureReader({
  number,
  source,
}: Pick<React.ComponentProps<typeof MushafPage>, 'number' | 'source'>) {
  const [words, setWords] = useState<readonly WordReference[]>([])
  return (
    <section
      aria-label="Foundation fixture reader"
      className="grid min-w-0 gap-3"
    >
      <Button
        icon="reset"
        variant="ghost"
        size="compact"
        onClick={() => setWords([])}
      >
        Clear highlights
      </Button>
      <MushafPage
        number={number}
        source={source}
        highlightedWords={words}
        onWordActivate={({ ref }) =>
          setWords((previous) =>
            previous.includes(ref)
              ? previous.filter((word) => word !== ref)
              : [...previous, ref],
          )
        }
      />
    </section>
  )
}
