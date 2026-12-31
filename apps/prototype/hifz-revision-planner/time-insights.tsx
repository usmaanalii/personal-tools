import { useBookSection } from './book-details'
import { BookSelect } from './book-select'
import { useState } from 'react'
import { type BookPage, periods, pageKey } from './enrolment'
import { average, comparablePages, samplesFor } from './reading-insights'
import { getCalendarDate, getToday } from './schedule'
import {
  disclosure,
  ledgerTable,
  bookRow,
  rowSummary,
  tabButton,
  primaryButton,
} from './recitation-styles'
import { formatBookDate } from './book-date'
import { RecitationTime, type Recital } from './recitation-time'
import type { EditReading } from './reading-link'
import type { Reading } from './enrolment'

function MissingTime({
  page,
  read,
  edit,
}: {
  readonly page: BookPage
  readonly read: Reading
  readonly edit: EditReading
}) {
  const [value, setValue] = useState<Recital>({
    completed_date: read.completed_date,
  })
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState('')
  return (
    <details>
      <summary className={disclosure}>
        Page {page.page} · {formatBookDate(read.completed_date, 'weekday')}
      </summary>

      <RecitationTime
        scheduled={read.scheduled_date}
        value={value}
        editing={editing}
        setEditing={setEditing}
        image={read.image_added_at}
        onChange={setValue}
      />

      {value.time_source && !editing && (
        <button
          type="button"
          className={primaryButton}
          disabled={status === 'Saving…'}
          onClick={async () => {
            setStatus('Saving…')
            try {
              await edit(page, read, value)
            } catch {
              setStatus('Couldn’t save. Try again.')
            }
          }}
        >
          Save time
        </button>
      )}

      <span role="status">{status}</span>
    </details>
  )
}

const hours = ['5 am–noon', 'Noon–5 pm', '5–10 pm', '10 pm–5 am']
const minimum = 5
export function TimeInsights({
  pages,
  edit,
}: {
  readonly pages: readonly BookPage[]
  readonly edit: EditReading
}) {
  const section = useBookSection('time')
  const { open } = section
  const [same, setSame] = useState(false)
  const [days, setDays] = useState(90)
  const [first, setFirst] = useState('Morning')
  const [second, setSecond] = useState('Evening')
  const since = days ? getCalendarDate(getToday(), 1 - days) : ''
  const samples = open ? samplesFor(pages, since) : []
  const missing = open
    ? pages.flatMap((page) =>
        page.completions
          .filter(
            (read) =>
              read.full_page !== false &&
              read.mistakes !== null &&
              !read.recited_at &&
              !read.recited_period &&
              read.completed_date >= since,
          )
          .map((read) => ({ page, read })),
      )
    : []
  const stats = periods.map((period) => {
    const rows = samples.filter((item) => item.period === period)
    return {
      period,
      count: rows.length,
      mean:
        rows.length >= minimum
          ? average(rows.map((row) => row.mistakes))
          : null,
    }
  })
  const largest = Math.max(1, ...stats.map((row) => row.mean ?? 0))
  const pairs = comparablePages(samples, first, second)
  const fewer = pairs.filter((row) => row.left < row.right).length
  const more = pairs.filter((row) => row.left > row.right).length
  function periodPicker(
    label: string,
    value: string,
    other: string,
    set: (val: string) => void,
  ) {
    return (
      <BookSelect
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {periods.map((period) => (
          <option key={period} disabled={period === other}>
            {period}
          </option>
        ))}
      </BookSelect>
    )
  }
  return (
    <details className={bookRow} {...section}>
      <summary className={rowSummary}>Mistakes by time of day</summary>

      {open && (
        <div className="grid gap-3 py-3">
          <BookSelect
            label="Reading history"
            labelClassName="flex flex-wrap items-center justify-between gap-x-3 text-sm text-book-muted"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={30}>Last 30 days</option>

            <option value={90}>Last 90 days</option>

            <option value={0}>All time</option>
          </BookSelect>

          <div className="flex gap-3">
            {['Time of day', 'Same pages'].map((title, i) => (
              <button
                key={title}
                className={tabButton}
                aria-current={same === Boolean(i) ? 'page' : undefined}
                type="button"
                onClick={() => setSame(Boolean(i))}
              >
                {title}
              </button>
            ))}
          </div>

          <div className="grid gap-4 py-3">
            <strong>Average mistakes per full page</strong>

            {!same ? (
              stats.map(({ period, count, mean }, i) => (
                <div className="grid gap-1" key={period}>
                  <div className="flex flex-wrap items-baseline justify-between gap-1">
                    <strong>{period}</strong>

                    <small>{hours[i]}</small>

                    <small>
                      {count} {count === 1 ? 'reading' : 'readings'}
                    </small>
                  </div>

                  {mean === null ? (
                    <small className="text-book-muted">
                      Too few readings to compare
                    </small>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div
                        aria-hidden="true"
                        className="w-full overflow-hidden rounded-full bg-book-wash"
                      >
                        <div
                          className="h-2 rounded-full bg-book-ink"
                          style={{ width: `${(100 * mean) / largest}%` }}
                        />
                      </div>

                      <b>{mean.toFixed(1)}</b>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {periodPicker('First period', first, second, setFirst)}

                  {periodPicker('Second period', second, first, setSecond)}
                </div>

                <span>
                  {pairs.length} matching{' '}
                  {pairs.length === 1 ? 'page' : 'pages'}
                </span>

                {pairs.length < minimum ? (
                  <small>
                    At least five matched pages are needed to compare.
                  </small>
                ) : (
                  <>
                    <div className="grid grid-cols-2 text-center font-book-slab text-2xl">
                      <strong>
                        {average(pairs.map((row) => row.left)).toFixed(1)}
                      </strong>

                      <strong>
                        {average(pairs.map((row) => row.right)).toFixed(1)}
                      </strong>
                    </div>

                    <strong>Mistakes in the {first.toLowerCase()}</strong>

                    <div>
                      Fewer mistakes on {fewer} {fewer === 1 ? 'page' : 'pages'}{' '}
                      · Same on {pairs.length - fewer - more} · More on {more}
                    </div>

                    <table className={ledgerTable}>
                      <thead>
                        <tr>
                          <th>Page</th>

                          <th>{first}</th>

                          <th>{second}</th>
                        </tr>
                      </thead>

                      <tbody>
                        {pairs.map((row) => (
                          <tr key={row.key}>
                            <td>{row.page}</td>

                            <td>{row.left.toFixed(1)}</td>

                            <td>{row.right.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </>
            )}
          </div>

          <details>
            <summary className={disclosure}>
              Missing time · {missing.length}
            </summary>

            {missing.map(({ page, read }) => (
              <MissingTime
                key={pageKey(page) + read.scheduled_date}
                page={page}
                read={read}
                edit={edit}
              />
            ))}
          </details>

          <details>
            <summary className={disclosure}>How this works</summary>
            Only full pages with a count and a local recitation time or part of
            day are included. Averages need five readings. Same pages matches
            edition, days since the previous reading and whether you logged
            salah, repetition or both. Each matching page counts once. This
            shows patterns and cannot establish a cause.
          </details>
        </div>
      )}
    </details>
  )
}
