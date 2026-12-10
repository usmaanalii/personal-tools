import { Button } from '@scratch-pages/ui'
import {
  mushafPageNumberSchema,
  qcfV2PageCount,
} from '@scratch-pages/api-contracts/quran-mushaf'
import { useRef, useState } from 'react'
import {
  MushafPage,
  type MushafWordActivation,
} from '../../features/mushaf/mushaf-page'
import { createQuranFoundationSource } from '../../features/mushaf/quran-foundation-source'

export default function QuranComMushafLab() {
  const [source] = useState(() => createQuranFoundationSource())
  const [number, setNumber] = useState(() => {
    if (source.pageCount === 1) return 1

    const requested = new URLSearchParams(window.location.search).get('page')
    return mushafPageNumberSchema.safeParse(Number(requested)).data ?? 1
  })
  const [entered, setEntered] = useState(String(number))
  const heading = useRef<HTMLHeadingElement>(null)
  const [selection, setSelection] = useState<MushafWordActivation | null>(null)

  function changePage(next: number) {
    if (next === number) return

    const url = new URL(window.location.href)

    url.searchParams.set('page', String(next))
    window.history.replaceState(window.history.state, '', url)
    setSelection(null)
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
        {source.pageCount > 1
          ? `Page ${number} of ${qcfV2PageCount}`
          : 'Page 1 only'}
      </p>
      {source.pageCount > 1 && (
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
      <MushafPage
        number={number}
        source={source}
        highlightedWords={selection ? [selection.ref] : []}
        onWordActivate={setSelection}
        onRetry={() => heading.current?.focus({ preventScroll: true })}
      />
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
