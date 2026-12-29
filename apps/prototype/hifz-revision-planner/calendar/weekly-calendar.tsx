import { useLayoutEffect, useRef } from 'react'
import { PassageHistory } from '../passage-history'
import {
  type BookPage,
  describePage,
  getCompletion,
  hasRepeatedPassage,
  pageKey,
} from '../enrolment'
import {
  backButton,
  detail,
  gridButton,
  meta,
  scrollTable,
  subheading,
  tableScroller,
} from '../recitation-styles'
import {
  type CompletionSave,
  getNextDue,
  getRecitationStatus,
} from '../recitations'
import {
  buildPageSchedule,
  getCalendarDate,
  getToday,
  getNextCycle,
} from '../schedule'
import { SurahRows } from './surah-rows'
import { DailyPages } from './daily-pages'
import { formatBookDate } from '../book-date'

function getMonday(date: string) {
  return getCalendarDate(date, -((new Date(date).getUTCDay() + 6) % 7))
}

export function WeeklyCalendar({
  anchor,
  setAnchor,
  pages,
  selected,
  onSelect,
  focusRow,
  save,
}: {
  readonly anchor: string | undefined
  readonly setAnchor: (date: string) => void
  readonly pages: readonly BookPage[]
  readonly selected: BookPage
  readonly onSelect: (record: BookPage) => void
  readonly focusRow: boolean
  readonly save: CompletionSave
}) {
  const row = useRef<HTMLButtonElement>(null)
  const today = getToday()
  const schedule = buildPageSchedule(selected)
  const openingDate = schedule.some((day) => day.date === today)
    ? today
    : selected.start_date
  const due = getNextDue(selected, schedule, today)
  const weekStart = getMonday(anchor ?? openingDate)
  const weekEnd = getCalendarDate(weekStart, 6)
  const monday = schedule.some(
    (day) => day.date >= weekStart && day.date <= weekEnd,
  )
    ? weekStart
    : getMonday(openingDate)
  const nextMonday = getCalendarDate(monday, 7)
  const week = Array.from({ length: 7 }, (_, index) =>
    getCalendarDate(monday, index),
  )
  const visible = pages
    .map((record) => {
      const planned = buildPageSchedule(record)

      return {
        record,
        days: week.map((day) => planned.find((item) => item.date === day)),
      }
    })
    .filter(({ days }) => days.some(Boolean))
  const dates = [...new Set(pages.map((record) => record.start_date))]
  const cycle =
    selected.cycleStart &&
    getNextCycle(selected.cycleStart, getCalendarDate(monday, -1))

  function rowLabel(record: BookPage) {
    const label = `Page ${record.page}`

    if (visible.filter((item) => item.record.page === record.page).length === 1)
      return label

    const passage = [
      label,
      `${record.first_aayah.join(':')}–${record.last_aayah.join(':')}`,
    ].join(', ')

    const sameDay = pages.filter(
      (page) =>
        page.start_date === record.start_date &&
        describePage(page) === describePage(record),
    )

    if (sameDay.length > 1)
      return `${passage}, started ${record.start_date}, entry ${sameDay.indexOf(record) + 1}`

    return hasRepeatedPassage(pages, record)
      ? `${passage}, started ${record.start_date}`
      : passage
  }

  useLayoutEffect(() => {
    if (focusRow && document.activeElement === document.body)
      row.current?.focus()
  }, [focusRow])

  useLayoutEffect(() => {
    if (save.isSuccess && document.activeElement === document.body)
      row.current?.focus()
  }, [save.isSuccess])

  return (
    <details
      open={focusRow}
      className="my-3 border-0 border-t border-solid border-book-rule"
    >
      <summary className="cursor-pointer py-4 font-book-slab font-bold">
        <span>This week</span>

        <span className="float-end font-sans text-sm text-book-muted">
          {formatBookDate(monday)} –{' '}
          {formatBookDate(getCalendarDate(monday, 6))}
        </span>
      </summary>

      <dl className="m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3">
        {week.map((date, index) => {
          const scheduled = visible.filter(
            ({ days }) => days[index]?.activity === 'Recite',
          )
          const remaining = scheduled
            .filter(({ record }) => !getCompletion(record, date))
            .sort((a, b) => a.record.page - b.record.page)
          const status = scheduled.length ? 'All read' : 'Rest'

          return (
            <div
              key={date}
              className="col-span-full grid grid-cols-subgrid items-start border-0 border-t border-solid border-book-rule py-3 text-book-ink"
              aria-current={date === today ? 'date' : undefined}
            >
              <dt className="font-bold">{formatBookDate(date, 'weekday')}</dt>

              <dd className="m-0 min-w-0 [&>fieldset:first-child]:mt-0">
                {date === cycle && (
                  <span className="block font-bold">New cycle</span>
                )}

                {remaining.length ? (
                  <DailyPages readings={remaining} />
                ) : (
                  status
                )}
              </dd>
            </div>
          )
        })}
      </dl>

      {dates.length > 1 && (
        <label className="mt-3 grid w-fit gap-1">
          Memorisation date
          <select
            className="ui-field-size rounded-sm border border-solid border-book-rule bg-book-paper text-book-ink"
            value={selected.start_date}
            onChange={(event) => {
              const match = pages.find(
                (record) => record.start_date === event.target.value,
              )
              if (!match) return

              setAnchor(match.start_date)
              onSelect(match)
            }}
          >
            {dates.map((day) => (
              <option key={day} value={day}>
                {formatBookDate(day, 'full')}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex flex-wrap justify-between">
        <button
          type="button"
          className={backButton}
          disabled={selected.start_date >= monday}
          onClick={() => setAnchor(getCalendarDate(monday, -7))}
        >
          Previous week
        </button>

        <button
          type="button"
          className={backButton}
          disabled={!schedule.some((day) => day.date >= nextMonday)}
          onClick={() => setAnchor(nextMonday)}
        >
          Next week
        </button>
      </div>

      <section
        aria-label="Weekly calendar"
        className={tableScroller}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to pan the table without activating its cells.
        tabIndex={0}
      >
        <table className={scrollTable}>
          <thead>
            <tr>
              <th scope="col">Page</th>

              {week.map((day) => (
                <th
                  scope="col"
                  key={day}
                  className="aria-[current=date]:bg-book-wash"
                  aria-current={day === today ? 'date' : undefined}
                >
                  <time dateTime={day}>{formatBookDate(day)}</time>
                </th>
              ))}
            </tr>
          </thead>

          <SurahRows rows={visible} columns={week.length + 1}>
            {({ record, days }) => (
              <tr key={pageKey(record)}>
                <th scope="row">
                  <button
                    type="button"
                    className={gridButton}
                    aria-label={rowLabel(record)}
                    aria-pressed={record === selected}
                    ref={record === selected ? row : undefined}
                    onClick={() => onSelect(record)}
                  >
                    {record.page}
                  </button>
                </th>

                {week.map((day, index) => {
                  const plan = days[index]

                  return (
                    <td
                      key={day}
                      className="data-[today=true]:bg-book-wash data-[start=true]:font-bold data-[start=true]:text-book-mark"
                      data-today={day === today}
                      data-start={day === record.start_date}
                    >
                      {plan?.stage && (
                        <span className="whitespace-nowrap text-book-muted">
                          {plan.stage}
                          {plan.begins && ' begins'} ·{' '}
                        </span>
                      )}

                      {plan?.activity === 'Recite'
                        ? getRecitationStatus(record, day, today)
                        : plan?.activity}
                    </td>
                  )
                })}
              </tr>
            )}
          </SurahRows>
        </table>
      </section>

      <section className={detail}>
        <h3 className={subheading}>{describePage(selected)}</h3>

        <p className={`${meta} text-balance`}>
          Day 1 · Memorisation · {formatBookDate(selected.start_date, 'full')}
        </p>

        {due && <p className={meta}>Next due · {formatBookDate(due.date)}</p>}

        <PassageHistory page={selected} />
      </section>
    </details>
  )
}
