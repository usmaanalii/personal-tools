import { Button } from '@scratch-pages/ui'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import '../../app/home.css'
import './mushaf.css'

const samplePages = [1, 2, 3, 302, 604]
const surahNames: Partial<Record<number, string>> = {
  1: 'الفَاتِحَة',
  2: 'البَقَرَة',
  112: 'الإِخْلَاص',
  113: 'الفَلَق',
  114: 'النَّاس',
}

const tokenSchema = z.object({
  glyph: z.string().min(1),
  text: z.string().min(1),
  ref: z
    .string()
    .regex(/^[1-9]\d*:[1-9]\d*:[1-9]\d*$/)
    .nullable(),
})
const lineSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('surah_name'),
    centered: z.boolean(),
    surah: z.number().refine((number) => Object.hasOwn(surahNames, number)),
  }),
  z.object({
    type: z.literal('ayah'),
    centered: z.boolean(),
    tokens: z.array(tokenSchema).min(1),
  }),
  z.object({ type: z.literal('basmallah'), centered: z.literal(true) }),
])
const pageSchema = z.object({
  page: z.number().int().positive(),
  fontIntegrity: z.string().regex(/^sha256-[A-Za-z0-9+/]{43}=$/),
  lines: z.array(lineSchema).min(1),
})

type Page = z.infer<typeof pageSchema>
type Selection = {
  readonly text: string
  readonly ref: string
  readonly trigger: HTMLButtonElement
  readonly keyboard: boolean
}
type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; page: Page }

function asset(baseName: string) {
  return new URL(
    `${import.meta.env.BASE_URL}qul/${baseName}`,
    window.location.origin,
  )
}

function fontFamily(page: Page) {
  return `QulPage${page.page}-${page.fontIntegrity.slice(7, 23).replace(/[^A-Za-z0-9]/g, '_')}`
}

async function loadPage(number: number) {
  const [response, fontResponse] = await Promise.all([
    fetch(asset(`p${number}.json`)),
    fetch(asset(`p${number}.woff2`)),
  ])
  if (!response.ok) throw new Error('Mushaf page data unavailable')
  if (!fontResponse.ok) throw new Error('Mushaf page font unavailable')

  const page = pageSchema.parse(await response.json())
  if (page.page !== number)
    throw new Error('Mushaf page does not match its URL')

  const bytes = await fontResponse.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const integrity = btoa(String.fromCharCode(...new Uint8Array(digest)))
  if (page.fontIntegrity !== `sha256-${integrity}`)
    throw new Error('Mushaf page font does not match its data')

  const font = new FontFace(fontFamily(page), bytes)
  document.fonts.add(await font.load())

  return page
}

export default function MushafLab() {
  const [number, setNumber] = useState(() => {
    const requested = Number(
      new URLSearchParams(window.location.search).get('page'),
    )
    return samplePages.includes(requested) ? requested : 1
  })
  const [cache] = useState(() => new Map<number, Promise<Page>>())
  const [attempt, setAttempt] = useState(0)

  function changePage(page: number) {
    const url = new URL(window.location.href)
    url.searchParams.set('page', String(page))
    window.history.replaceState(window.history.state, '', url)
    setNumber(page)
  }

  return (
    <main className="playground-shell mx-auto min-h-dvh max-w-[44rem] px-4 pt-6 pb-28 font-ui-body text-ui-foreground">
      <a
        className="inline-flex min-h-11 items-center text-ui-primary underline-offset-4 focus-visible:outline-3 focus-visible:outline-ui-focus"
        href={import.meta.env.BASE_URL}
      >
        ← All playground pages
      </a>
      <h1 className="mt-2 mb-1 font-ui-heading text-3xl font-bold">
        Mushaf layout lab
      </h1>
      <p className="mt-0 mb-3 text-sm text-ui-muted">
        QCF V2 (1421H print) · {samplePages.length} sample pages
      </p>
      <label className="mb-4 flex w-fit items-center gap-3">
        Sample page
        <select
          className="min-h-11 rounded-ui-control border border-ui-border bg-ui-surface px-2 focus-visible:outline-3 focus-visible:outline-ui-focus"
          value={number}
          onChange={(event) => changePage(Number(event.currentTarget.value))}
        >
          {samplePages.map((page) => (
            <option key={page} value={page}>
              {page}
            </option>
          ))}
        </select>
      </label>
      <MushafPage
        key={`${number}:${attempt}`}
        number={number}
        cache={cache}
        retry={() => setAttempt((previous) => previous + 1)}
      />
    </main>
  )
}

function MushafPage({
  number,
  cache,
  retry,
}: {
  readonly number: number
  readonly cache: Map<number, Promise<Page>>
  readonly retry: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [selection, setSelection] = useState<Selection | null>(null)

  useEffect(() => {
    let current = true
    let request = cache.get(number)

    if (!request) {
      request = loadPage(number).catch((error: unknown) => {
        cache.delete(number)
        throw error
      })
      cache.set(number, request)
    }

    void request.then(
      (page) => {
        if (current) setState({ status: 'ready', page })
      },
      () => {
        if (current) setState({ status: 'failed' })
      },
    )

    return () => {
      current = false
    }
  }, [cache, number])

  function dismissSelection() {
    selection?.trigger.focus()
    setSelection(null)
  }

  return (
    <>
      <div
        className="mushaf-sheet rounded-ui-card border border-ui-border bg-ui-surface"
        data-opening={number <= 2}
      >
        {state.status === 'loading' && (
          <p className="p-4" role="status">
            Loading Mushaf page {number}…
          </p>
        )}
        {state.status === 'failed' && (
          <div className="p-4">
            <p role="alert">Mushaf page {number} could not be loaded.</p>
            <Button onClick={retry}>Retry</Button>
          </div>
        )}
        {state.status === 'ready' && (
          <section
            className="mushaf-lines"
            aria-label={`Mushaf page ${number}`}
            style={{ fontFamily: fontFamily(state.page) }}
            lang="ar"
            dir="rtl"
            translate="no"
          >
            {state.page.lines.map((line, index) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: A line's ordinal is fixed by the source edition.
                key={index}
                className="mushaf-line"
                data-centered={line.centered}
              >
                {line.type === 'surah_name' ? (
                  <h2 className="mushaf-heading">
                    سُورَةُ {surahNames[line.surah]}
                  </h2>
                ) : line.type === 'basmallah' ? (
                  <p className="mushaf-heading">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
                ) : (
                  line.tokens.map(({ glyph, text, ref }, tokenIndex) => {
                    if (ref === null) {
                      return (
                        <span
                          // biome-ignore lint/suspicious/noArrayIndexKey: A marker's ordinal within its source line is fixed.
                          key={tokenIndex}
                          className="mushaf-glyph"
                          aria-hidden="true"
                        >
                          {glyph}
                        </span>
                      )
                    }

                    return (
                      <button
                        key={ref}
                        type="button"
                        className="mushaf-glyph mushaf-word"
                        aria-pressed={selection?.ref === ref}
                        onClick={(event) =>
                          setSelection({
                            ref,
                            text,
                            trigger: event.currentTarget,
                            keyboard: event.detail === 0,
                          })
                        }
                      >
                        <span className="sr-only">{text}</span>
                        <span
                          className="mushaf-word-shape"
                          aria-hidden="true"
                          data-glyph={glyph}
                        />
                      </button>
                    )
                  })
                )}
              </div>
            ))}
          </section>
        )}
      </div>
      {selection && (
        <section
          aria-label="Selected word"
          className="mushaf-selection rounded-ui-card border border-ui-border bg-ui-surface shadow-ui-card"
        >
          <div className="flex flex-wrap items-center gap-x-4" role="status">
            <strong className="text-xl" lang="ar" dir="rtl" translate="no">
              {selection.text}
            </strong>
            <span>{selection.ref}</span>
          </div>
          <Button
            variant="outline"
            size="compact"
            ref={(button) => {
              if (selection.keyboard) button?.focus({ preventScroll: true })
            }}
            onClick={dismissSelection}
            onKeyDown={(event) => {
              if (event.key === 'Escape') dismissSelection()
            }}
          >
            Close word details
          </Button>
        </section>
      )}
    </>
  )
}
