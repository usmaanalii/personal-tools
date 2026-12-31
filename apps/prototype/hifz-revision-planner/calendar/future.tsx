import { BookDetails, useBookSection } from '../book-details'
import { useRevisionDay } from '../revision-deadline'
import { BookSelect } from '../book-select'
import { useState } from 'react'
import { formatBookDate } from '../book-date'
import {
  type BookPage,
  describePage,
  getCompletion,
  pageKey,
} from '../enrolment'
import { groupBy, mistakeLabel } from '../practice'
import { PagePreview } from '../passage-preview'
import { PracticeLog, type PracticeSave } from '../practice-log'
import { intervalsFor, daysBetween } from '../reading-insights'
import {
  disclosure,
  field,
  bookSection,
  sectionSummary,
  bookRow,
  rowSummary,
  summaryCount,
  tabButton,
} from '../recitation-styles'
import { buildPageSchedule, getCalendarDate } from '../schedule'
import { DailyPages } from './daily-pages'

function upcoming(record: BookPage, from: string) {
  const end = getCalendarDate(from, 90)
  return buildPageSchedule(record, end).filter(
    (day) =>
      day.activity === 'Recite' &&
      day.date >= from &&
      day.date <= end &&
      !getCompletion(record, day.date),
  )
}
const month = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
export function PageFuture({
  record,
  from,
}: {
  readonly record: BookPage
  readonly from: string
}) {
  const { today } = useRevisionDay()
  const days = upcoming(record, today).filter((day) => day.date >= from)
  const rows = days.map((day, index) => {
    const previous = days[index - 1]?.date
    const gap = daysBetween(previous ?? today, day.date)
    return (
      <li
        key={day.date}
        className="border-0 border-s-2 border-solid border-book-rule ps-4 py-2 marker:text-book-mark"
      >
        <span className="float-end text-sm text-book-muted">
          {day.stage || 'Consolidation'}
        </span>

        <strong className={index === 0 ? 'text-book-mark' : ''}>
          {formatBookDate(day.date, 'weekday')}
        </strong>

        <small className="block">
          {gap === 0
            ? 'Today'
            : (previous ? '' : 'In ') +
              gap +
              (gap === 1 ? ' day' : ' days') +
              (previous ? ' later' : '')}
        </small>
      </li>
    )
  })
  return (
    <>
      {!rows.length ? (
        <p>No upcoming readings.</p>
      ) : (
        <ol className="ps-5">{rows.slice(0, 3)}</ol>
      )}

      {rows.length > 3 && (
        <details>
          <summary className={disclosure}>
            Later dates · {rows.length - 3}
          </summary>

          <ol start={4} className="ps-5">
            {rows.slice(3)}
          </ol>
        </details>
      )}

      <PagePreview record={record} />
    </>
  )
}

export function FutureReadings({
  pages,
  selected,
  onSelect,
  save,
}: {
  readonly pages: readonly BookPage[]
  readonly selected: BookPage
  readonly onSelect: (record: BookPage) => void
  readonly save: PracticeSave
}) {
  const section = useBookSection('future')
  const { open } = section
  const [byPage, setByPage] = useState(false)
  const { today } = useRevisionDay()
  const [selectedDate, setDate] = useState<string>()
  const date = selectedDate ?? getCalendarDate(today, 1)
  const from = date.localeCompare(today) >= 0 ? date : today
  const last = intervalsFor(selected).at(-1)?.read
  const readings =
    open && !byPage
      ? pages
          .flatMap((record) =>
            upcoming(record, today)
              .filter((day) => day.date >= from)
              .map((day) => ({ record, date: day.date })),
          )
          .sort(
            (a, b) =>
              a.date.localeCompare(b.date) || a.record.page - b.record.page,
          )
      : []
  const dates = [...groupBy(readings, (item) => item.date)]
  function renderDay([day, items]: (typeof dates)[number], nested: boolean) {
    return (
      <BookDetails
        section={`future-${day}`}
        key={day}
        open={day === readings[0]?.date}
        className={nested ? undefined : bookRow}
      >
        <summary className={nested ? disclosure : rowSummary}>
          {formatBookDate(day, 'weekday')}

          <small className={summaryCount}>
            {items.length} {items.length === 1 ? 'page' : 'pages'}
          </small>
        </summary>

        <DailyPages readings={items} />
      </BookDetails>
    )
  }
  return (
    <details className={bookSection} {...section}>
      <summary className={sectionSummary}>Future readings</summary>

      {open && (
        <div className="grid min-w-0 pb-3">
          <div className="flex flex-wrap items-end justify-between py-2">
            <div className="flex gap-3">
              {['By date', 'By page'].map((name, i) => (
                <button
                  key={name}
                  type="button"
                  className={tabButton}
                  aria-current={byPage === Boolean(i) ? 'page' : undefined}
                  onClick={() => setByPage(i === 1)}
                >
                  {name}
                </button>
              ))}
            </div>

            <label className={field}>
              Go to date
              <input
                type="date"
                min={today}
                max={getCalendarDate(today, 90)}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>

          {byPage ? (
            <div>
              <BookSelect
                label="Change page"
                labelClassName={field}
                value={pageKey(selected)}
                onChange={(e) => {
                  const found = pages.find((p) => pageKey(p) === e.target.value)
                  if (found) onSelect(found)
                }}
              >
                {pages.map((page) => (
                  <option key={pageKey(page)} value={pageKey(page)}>
                    {describePage(page)} · {formatBookDate(page.start_date)}
                  </option>
                ))}
              </BookSelect>

              <PageFuture record={selected} from={from} />

              {last && (
                <>
                  <p>
                    Last reading · {formatBookDate(last.completed_date)} ·{' '}
                    {mistakeLabel(last.mistakes)}
                  </p>

                  <PracticeLog page={selected} read={last} save={save} />
                </>
              )}
            </div>
          ) : (
            <>
              {dates.length === 0 && <p>No readings in this period.</p>}

              {dates.slice(0, 4).map((day) => renderDay(day, false))}

              {[
                ...groupBy(dates.slice(4), ([day]) =>
                  month.format(new Date(day)),
                ),
              ].map(([name, days]) => (
                <BookDetails
                  section={`month-${name}`}
                  key={name}
                  className={bookRow}
                >
                  <summary className={rowSummary}>
                    {name}

                    <small className={summaryCount}>
                      {days.length} {days.length === 1 ? 'date' : 'dates'}
                    </small>
                  </summary>

                  {days.map((day) => renderDay(day, true))}
                </BookDetails>
              ))}
            </>
          )}

          <small className="text-book-muted">
            Next 90 days · Rest days hidden
          </small>
        </div>
      )}
    </details>
  )
}
