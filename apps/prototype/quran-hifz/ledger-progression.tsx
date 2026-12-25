import { formatDate, type LedgerPage } from './recitation-fixture'

import {
  detail,
  gridButton,
  markSymbol,
  paragraph,
  scrollTable,
  subheading,
  tableScroller,
} from './recitation-styles'

const stages = Array.from({ length: 9 }, (_, index) => `1–${index + 1}`)

export function LedgerProgression({
  pages,
  selected,
  onSelect,
}: {
  readonly pages: readonly LedgerPage[]
  readonly selected: LedgerPage | undefined
  readonly onSelect: (page: number) => void
}) {
  return (
    <>
      <section
        className={tableScroller}
        aria-label="Stage columns"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to pan the table without activating its cells.
        tabIndex={0}
      >
        <table className={`${scrollTable} min-w-[46rem]`}>
          <caption className="sr-only">Page progression</caption>
          <thead>
            <tr>
              <th scope="col">Page</th>
              <th scope="col">Days 1–7</th>
              {stages.map((stage) => (
                <th scope="col" key={stage}>
                  {stage}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pages.map((entry) => (
              <tr
                key={entry.page}
                className="data-[selected=true]:[--book-row:var(--color-book-wash)]"
                data-selected={selected?.page === entry.page}
              >
                <th scope="row">
                  <button
                    className={gridButton}
                    type="button"
                    aria-label={`Page ${entry.page}`}
                    aria-pressed={selected?.page === entry.page}
                    onClick={() => onSelect(entry.page)}
                  >
                    {entry.page}
                  </button>
                </th>
                <td>
                  <span
                    className={`${markSymbol} text-book-mark`}
                    aria-hidden="true"
                  >
                    ○
                  </span>
                  <span className="sr-only">Current</span>
                </td>
                <td>{formatDate(entry.stageStart)}</td>
                {stages.slice(1).map((stage) => (
                  <td key={stage}>
                    <span aria-hidden="true">·</span>
                    <span className="sr-only">Future stage</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {selected && (
        <section className={detail} aria-label="Selected page progression">
          <h3 className={subheading}>Page {selected.page} · Consolidation</h3>
          <p className={paragraph}>
            Start spaced review on {formatDate(selected.stageStart)} (stage
            1–1).
          </p>
          <p className={paragraph}>
            This follows six days of daily recitation.
          </p>
        </section>
      )}
      <p className={paragraph}>
        Dates after consolidation are pending confirmation.
      </p>
    </>
  )
}
