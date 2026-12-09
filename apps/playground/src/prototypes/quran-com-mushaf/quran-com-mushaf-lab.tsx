import { Button } from '@scratch-pages/ui'
import {
  mushafPageNumberSchema,
  qcfV2PageCount,
} from '@scratch-pages/api-contracts/quran-mushaf'
import { useEffect, useRef, useState } from 'react'
import { getFittedFontSize } from '../../features/mushaf/mushaf-fit'
import {
  hasHostedEdition,
  initialPageNumber,
  loadMushafPage,
} from './page-one-assets'
import './quran-com-mushaf.css'

type Page = Awaited<ReturnType<typeof loadMushafPage>>
type PageState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; page: Page; fontSize: number | undefined }
type Selection = {
  readonly text: string
  readonly ref: string
  readonly trigger: HTMLButtonElement
  readonly keyboard: boolean
}

function fitOrdinaryPage({ lines, font }: Page) {
  const context = document.createElement('canvas').getContext('2d')

  if (!context) return 5.6

  context.font = `100px "${font.family}"`

  return getFittedFontSize(
    lines.flatMap((line) =>
      'tokens' in line
        ? [line.tokens.map((token) => context.measureText(token.glyph).width)]
        : [],
    ),
  )
}

export default function QuranComMushafLab() {
  const [number, setNumber] = useState(initialPageNumber)
  const [entered, setEntered] = useState(String(number))
  const [state, setState] = useState<PageState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const [selection, setSelection] = useState<Selection | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let pageFont: FontFace | undefined

    void loadMushafPage(number, {
      signal: controller.signal,
      cache: attempt > 0 ? 'reload' : 'default',
    }).then(
      (loaded) => {
        if (controller.signal.aborted) return

        document.fonts.add(loaded.font)
        pageFont = loaded.font
        setState({
          status: 'ready',
          page: loaded,
          fontSize: number > 2 ? fitOrdinaryPage(loaded) : undefined,
        })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'failed' })
      },
    )

    return () => {
      controller.abort()
      if (pageFont) document.fonts.delete(pageFont)
    }
  }, [attempt, number])

  function retry() {
    heading.current?.focus({ preventScroll: true })
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }

  function changePage(next: number) {
    if (next === number) return

    const url = new URL(window.location.href)

    url.searchParams.set('page', String(next))
    window.history.replaceState(window.history.state, '', url)
    setSelection(null)
    setState({ status: 'loading' })
    setAttempt(0)
    setNumber(next)
    setEntered(String(next))

    if (next === 1 || next === qcfV2PageCount)
      heading.current?.focus({ preventScroll: true })
  }

  function closeDetails() {
    selection?.trigger.focus({ preventScroll: true })
    setSelection(null)
  }

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-4 pb-28 font-ui-body text-ui-foreground">
      <a
        className="inline-flex min-h-11 items-center text-ui-primary focus-visible:outline-3 focus-visible:outline-ui-focus"
        href={import.meta.env.BASE_URL}
      >
        ← All playground pages
      </a>
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-2 mb-1 font-ui-heading text-3xl font-bold"
      >
        Quran.com Mushaf lab
      </h1>
      <p className="mt-0 mb-4 text-sm text-ui-muted">
        QCF V2 ·{' '}
        {hasHostedEdition()
          ? `Page ${number} of ${qcfV2PageCount}`
          : 'Page 1 only'}
      </p>
      {hasHostedEdition() && (
        <nav
          aria-label="Mushaf pages"
          className="mb-4 flex flex-wrap items-end gap-2"
        >
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const page = mushafPageNumberSchema.safeParse(Number(entered))

              if (page.success) changePage(page.data)
            }}
          >
            <label className="grid gap-1 text-sm">
              Page number
              <input
                className="min-h-11 w-24 rounded-ui-control border border-ui-border bg-ui-surface px-2 focus-visible:outline-3 focus-visible:outline-ui-focus"
                type="number"
                inputMode="numeric"
                min={1}
                max={qcfV2PageCount}
                required
                value={entered}
                onChange={(event) => setEntered(event.currentTarget.value)}
              />
            </label>
            <Button type="submit" variant="outline" size="compact">
              Go
            </Button>
          </form>
          <Button
            variant="outline"
            size="compact"
            disabled={number === 1}
            onClick={() => changePage(number - 1)}
          >
            Previous page
          </Button>
          <Button
            variant="outline"
            size="compact"
            disabled={number === qcfV2PageCount}
            onClick={() => changePage(number + 1)}
          >
            Next page
          </Button>
        </nav>
      )}
      <div
        className="qcf-opening-sheet rounded-ui-card border border-ui-border bg-ui-surface"
        data-layout={
          number > 2 ? 'ordinary' : number === 2 ? 'second' : 'opening'
        }
      >
        {state.status === 'loading' && (
          <p className="p-4" role="status">
            Loading Mushaf page {number}…
          </p>
        )}
        {state.status === 'failed' && (
          <div className="p-4">
            <p className="mt-0" role="alert">
              Mushaf page {number} could not be loaded.
            </p>
            <Button variant="outline" onClick={retry}>
              Retry
            </Button>
          </div>
        )}
        {state.status === 'ready' && (
          <section
            aria-label={`Mushaf page ${number}`}
            lang="ar"
            dir="rtl"
            translate="no"
          >
            {number === 1 && (
              <h2 className="qcf-opening-heading">سُورَةُ الْفَاتِحَةِ</h2>
            )}
            <div
              className="qcf-opening-text"
              style={{
                fontFamily: state.page.font.family,
                fontSize:
                  state.fontSize === undefined
                    ? undefined
                    : `${state.fontSize}cqi`,
              }}
            >
              {state.page.lines.map((line) => {
                if ('kind' in line) {
                  return line.kind === 'heading' ? (
                    <h2
                      className="qcf-edition-decoration qcf-opening-line"
                      key={line.number}
                    >
                      سُورَةُ {line.arabic}
                    </h2>
                  ) : (
                    <p
                      className="qcf-edition-decoration qcf-opening-line"
                      key={line.number}
                    >
                      بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                    </p>
                  )
                }

                return (
                  <div className="qcf-opening-line" key={line.number}>
                    {line.tokens.map(({ position, glyph, text, ref }) =>
                      ref === null ? (
                        <span
                          className="qcf-opening-glyph"
                          key={position}
                          aria-hidden="true"
                        >
                          {glyph}
                        </span>
                      ) : (
                        <button
                          type="button"
                          key={position}
                          className="qcf-opening-glyph qcf-opening-word"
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
                            className="qcf-word-shape"
                            data-glyph={glyph}
                            aria-hidden="true"
                          />
                        </button>
                      ),
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}
      </div>
      <p className="mt-3 text-sm text-ui-muted">
        Data and font provided by{' '}
        <a
          className="text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
          href="https://quran.foundation/"
        >
          Quran Foundation
        </a>
        .
      </p>
      {selection && (
        <section
          aria-label="Selected word"
          className="fixed inset-x-4 bottom-4 z-10 mx-auto flex max-w-md flex-wrap items-center justify-between gap-3 rounded-ui-card border border-ui-border bg-ui-surface p-3 shadow-ui-card"
        >
          <div role="status" className="flex flex-wrap items-center gap-3">
            <strong lang="ar" dir="rtl" translate="no" className="text-xl">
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
            onClick={closeDetails}
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeDetails()
            }}
          >
            Close word details
          </Button>
        </section>
      )}
    </main>
  )
}
