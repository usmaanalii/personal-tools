import { Button } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import { loadPageOne } from './page-one-assets'
import './quran-com-mushaf.css'

type Page = Awaited<ReturnType<typeof loadPageOne>>
type PageState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; page: Page }
type Selection = {
  readonly text: string
  readonly ref: string
  readonly trigger: HTMLButtonElement
  readonly keyboard: boolean
}

export default function QuranComMushafLab() {
  const [state, setState] = useState<PageState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const [selection, setSelection] = useState<Selection | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let pageFont: FontFace | undefined

    void loadPageOne({
      signal: controller.signal,
      cache: attempt > 0 ? 'reload' : 'default',
    }).then(
      (loaded) => {
        if (controller.signal.aborted) return

        document.fonts.add(loaded.font)
        pageFont = loaded.font
        setState({ status: 'ready', page: loaded })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'failed' })
      },
    )

    return () => {
      controller.abort()
      if (pageFont) document.fonts.delete(pageFont)
    }
  }, [attempt])

  function retry() {
    heading.current?.focus({ preventScroll: true })
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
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
      <p className="mt-0 mb-4 text-sm text-ui-muted">QCF V2 · Page 1 only</p>
      <div className="qcf-opening-sheet rounded-ui-card border border-ui-border bg-ui-surface">
        {state.status === 'loading' && (
          <p className="p-4" role="status">
            Loading Mushaf page 1…
          </p>
        )}
        {state.status === 'failed' && (
          <div className="p-4">
            <p className="mt-0" role="alert">
              Mushaf page 1 could not be loaded.
            </p>
            <Button variant="outline" onClick={retry}>
              Retry
            </Button>
          </div>
        )}
        {state.status === 'ready' && (
          <section
            aria-label="Mushaf page 1"
            lang="ar"
            dir="rtl"
            translate="no"
          >
            <h2 className="qcf-opening-heading">سُورَةُ الْفَاتِحَةِ</h2>
            <div
              className="qcf-opening-text"
              style={{ fontFamily: state.page.font.family }}
            >
              {state.page.lines.map(({ number, tokens }) => (
                <div className="qcf-opening-line" key={number}>
                  {tokens.map(({ position, glyph, text, ref }) =>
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
                        aria-label={text}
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
                        <span aria-hidden="true">{glyph}</span>
                      </button>
                    ),
                  )}
                </div>
              ))}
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
