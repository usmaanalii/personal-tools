import {
  formatDate,
  formatWeekday,
  type LedgerPage,
  today,
  week,
} from './recitation-fixture'

import {
  gridButton,
  markSymbol,
  scrollTable,
  paragraph,
  tableScroller,
} from './recitation-styles'

const marks = {
  Memorisation: '+',
  Read: '✓',
  Overdue: '◇',
  'Due today': '○',
  Scheduled: '·',
  Rest: '—',
  'Stage 1–1 begins · Rest': '—',
  'No entry': '',
}

type Mark = keyof typeof marks

function getMark(entry: LedgerPage, date: number): Mark {
  const day = entry.schedule.find((item) => Date.parse(item.date) === date)

  if (!day) return 'No entry'
  if (day.activity === 'Memorisation') return 'Memorisation'
  if (day.begins && day.stage === '1–1') return 'Stage 1–1 begins · Rest'
  if (day.activity === 'Rest') return 'Rest'
  if (entry.reads.includes(date)) return 'Read'
  if (date < today) return 'Overdue'
  if (date === today) return 'Due today'

  return 'Scheduled'
}

function MarkSymbol({ mark }: { readonly mark: Mark }) {
  return (
    <span
      className={`${markSymbol} ${mark === 'Rest' || mark === 'Scheduled' ? 'text-book-muted' : 'text-book-mark'}`}
      aria-hidden="true"
    >
      {marks[mark]}
    </span>
  )
}

export function LedgerCalendar({
  pages,
  selected,
  onSelect,
  onReview,
  hasReview,
}: {
  readonly pages: readonly LedgerPage[]
  readonly selected: number
  readonly onSelect: (page: number) => void
  readonly hasReview: (page: number, date: number) => boolean
  readonly onReview: (
    entry: LedgerPage,
    date: number,
    trigger: HTMLButtonElement,
  ) => void
}) {
  return (
    <>
      <section
        className={tableScroller}
        aria-label="Weekly calendar"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to pan the table without activating its cells.
        tabIndex={0}
      >
        <table className={`${scrollTable} min-w-[25rem]`}>
          <caption className="sr-only">Weekly recitations</caption>

          <thead>
            <tr>
              <th scope="col">Page</th>

              {week.map((date) => (
                <th
                  scope="col"
                  key={date}
                  aria-label={formatDate(date)}
                  className="aria-[current=date]:bg-book-wash"
                  aria-current={date === today ? 'date' : undefined}
                >
                  {formatWeekday(date)}

                  <br />

                  <time dateTime={new Date(date).toISOString().slice(0, 10)}>
                    {new Date(date).getUTCDate()}
                  </time>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {pages.map((entry) => (
              <tr
                key={entry.page}
                className="data-[selected=true]:[--book-row:var(--color-book-wash)]"
                data-selected={selected === entry.page}
              >
                <th scope="row">
                  <button
                    className={gridButton}
                    type="button"
                    aria-label={`Page ${entry.page}`}
                    aria-pressed={selected === entry.page}
                    onClick={() => onSelect(entry.page)}
                  >
                    {entry.page}
                  </button>
                </th>

                {week.map((date) => {
                  const mark = getMark(entry, date)

                  return (
                    <td
                      key={date}
                      className="data-[today=true]:bg-book-wash"
                      data-today={date === today}
                    >
                      {mark === 'Due today' ||
                      mark === 'Overdue' ||
                      hasReview(entry.page, date) ? (
                        <button
                          className={gridButton}
                          type="button"
                          aria-label={`Page ${entry.page}, ${formatDate(date)}: ${mark}`}
                          onClick={(event) =>
                            onReview(entry, date, event.currentTarget)
                          }
                        >
                          <MarkSymbol mark={mark} />
                        </button>
                      ) : (
                        <>
                          <MarkSymbol mark={mark} />

                          <span className="sr-only">{mark}</span>
                        </>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <ul
        className="mt-[0.65rem] mb-[0.85rem] flex list-none flex-wrap gap-x-[0.9rem] gap-y-1 p-0 font-book-mono text-[0.8rem]/normal"
        aria-label="Calendar key"
      >
        {(
          ['Due today', 'Read', 'Rest', 'Overdue'] satisfies readonly Mark[]
        ).map((mark) => (
          <li key={mark}>
            <MarkSymbol mark={mark} /> {mark}
          </li>
        ))}
      </ul>

      <p className={paragraph}>Simulated date · {formatDate(today)} 2026</p>
    </>
  )
}
