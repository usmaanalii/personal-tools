import { BookDetails } from '../book-details'
import { useRevisionDay } from '../revision-deadline'
import { ReadingLink } from '../reading-link'
import { BookSelect } from '../book-select'
import { mistakeLabel } from '../practice'
import { useLayoutEffect, useRef, type RefObject } from 'react'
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
  bookSection,
  sectionSummary,
  bookRow,
  rowSummary,
  summaryCount,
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
import { buildPageSchedule, getCalendarDate, getNextCycle } from '../schedule'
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
  grid,
  focusRow,
  save,
}: {
  readonly anchor: string | undefined
  readonly setAnchor: (date: string) => void
  readonly pages: readonly BookPage[]
  readonly selected: BookPage
  readonly onSelect: (record: BookPage) => void
  readonly grid: RefObject<HTMLDetailsElement | null>
  readonly focusRow: boolean
  readonly save: CompletionSave
}) {
  const row = useRef<HTMLButtonElement>(null)
  const { today } = useRevisionDay()
  const schedule = buildPageSchedule(selected, today)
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
      const planned = buildPageSchedule(record, today)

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
    if (
      save.isSuccess &&
      grid.current?.open &&
      grid.current.parentElement?.closest('details[open]') &&
      document.activeElement === document.body
    )
      row.current?.focus()
  }, [save.isSuccess, grid])

  return (
    <BookDetails section="week" open={focusRow} className={bookSection}>
      <summary className={sectionSummary}>
        <span>This week</span>

        <small className={summaryCount}>
          {formatBookDate(monday)} –{' '}
          {formatBookDate(getCalendarDate(monday, 6))}
        </small>
      </summary>

      <div>
        <div className="flex justify-between py-2 text-sm text-book-muted">
          <strong>Pages</strong>

          <span>× = recitations</span>
        </div>

        {week.map((date, index) => {
          const scheduled = visible.filter(
            ({ days }) => days[index]?.activity === 'Recite',
          )
          const remaining = scheduled
            .filter(({ record }) => !getCompletion(record, date))
            .sort((a, b) => a.record.page - b.record.page)
          const done = scheduled.flatMap(({ record }) => {
            const read = getCompletion(record, date)
            return read ? [{ record, read }] : []
          })
          const total = scheduled.length
          const status = !total
            ? 'Rest day'
            : !remaining.length
              ? `${done.length} read`
              : date < today
                ? `${remaining.length} overdue`
                : date === today
                  ? `${done.length} of ${total} read`
                  : total + (total === 1 ? ' page' : ' pages')
          return (
            <BookDetails
              section={`week-${date}`}
              key={date}
              open={date === today}
              className={bookRow}
            >
              <summary
                className={rowSummary}
                aria-current={date === today ? 'date' : undefined}
              >
                <span>
                  {formatBookDate(date, 'weekday')}

                  {date === cycle && (
                    <span className="block font-bold">New cycle</span>
                  )}
                </span>

                <small
                  className={`${summaryCount} ${date < today && remaining.length ? 'text-book-mark!' : ''}`}
                >
                  {status}
                </small>
              </summary>

              {!!remaining.length && <DailyPages readings={remaining} />}

              {done.map(({ record, read }) => (
                <ReadingLink key={pageKey(record)} page={record} read={read}>
                  <span className="me-auto">✓ {rowLabel(record)}</span>

                  <span>{mistakeLabel(read.mistakes)}</span>
                </ReadingLink>
              ))}

              {!total && <small>No recitations scheduled.</small>}
            </BookDetails>
          )
        })}
      </div>

      {dates.length > 1 && (
        <BookSelect
          label="Memorisation date"
          labelClassName="mt-3 grid w-fit gap-1"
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
        </BookSelect>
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

      <BookDetails section="grid" ref={grid} className={bookRow}>
        <summary className={rowSummary}>Grid view</summary>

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
      </BookDetails>

      <section className={detail}>
        <h3 className={subheading}>{describePage(selected)}</h3>

        <p className={`${meta} text-balance`}>
          Day 1 · Memorisation · {formatBookDate(selected.start_date, 'full')}
        </p>

        {due && <p className={meta}>Next due · {formatBookDate(due.date)}</p>}

        <PassageHistory page={selected} />
      </section>
    </BookDetails>
  )
}
