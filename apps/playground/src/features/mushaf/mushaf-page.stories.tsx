import { Button } from '@scratch-pages/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useId, useLayoutEffect, useState } from 'react'
import { MushafPage, pageCount, type WordReference } from './mushaf-page'

const assetBaseUrl: string = import.meta.env.STORYBOOK_QUL_ASSETS
const propDocumentation = {
  number: 'One-based page number in the 604-page QCF V2 edition.',
  assetBaseUrl:
    'Optional URL to a directory of matching QUL JSON and WOFF2 pairs. The URL ends in a slash.',
  highlightedWords: 'Controlled list of one-based surah:ayah:word references.',
  onWordActivate:
    'Enables native word buttons and receives readable Arabic, the reference, the triggering button, and keyboard activation.',
  children:
    'Optional content behind the reading lines, such as a page-background button.',
}

const meta = {
  title: 'Playground/Mushaf',
  component: MushafPage,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { number: 3, assetBaseUrl },
  argTypes: {
    number: {
      description: propDocumentation.number,
      control: { type: 'number', min: 1, max: pageCount, step: 1 },
    },
    assetBaseUrl: {
      description: propDocumentation.assetBaseUrl,
      control: false,
    },
    highlightedWords: {
      description: propDocumentation.highlightedWords,
      control: 'object',
    },
    onWordActivate: {
      description: propDocumentation.onWordActivate,
      control: false,
    },
    children: { description: propDocumentation.children, control: false },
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
          <Button variant="outline" onClick={() => setWords([])}>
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
  render: ({ number }) => <AssetState number={number} failure={false} />,
}

export const AssetFailure: Story = {
  render: ({ number }) => <AssetState number={number} failure />,
}

export const PublicInterface: Story = {
  render: () => (
    <article className="mx-auto max-w-prose">
      <h1 className="font-ui-heading text-2xl font-bold">Mushaf page props</h1>
      <dl className="grid gap-2">
        {Object.entries(propDocumentation).map(([name, description]) => (
          <div key={name}>
            <dt className="font-mono font-bold">{name}</dt>
            <dd className="m-0">{description}</dd>
          </div>
        ))}
      </dl>
      <pre className="overflow-auto">
        <code>{'<MushafPage number={3} />'}</code>
      </pre>
    </article>
  ),
}
