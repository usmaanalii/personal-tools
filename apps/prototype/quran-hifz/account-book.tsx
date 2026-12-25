import { Icon } from '@scratch-pages/ui'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { buildSchedule, getCalendarDate, getPlannedDay } from './schedule'
import {
  MushafSourceSelect,
  type MushafSourceChoice,
} from '../src/features/mushaf/mushaf-source-select'
import { pageCount, validPage } from '../src/features/mushaf/mushaf-pages'
import {
  backButton,
  gridButton,
  scrollTable,
  tableScroller,
  detail,
  meta,
  primaryButton,
  subheading,
  viewHeading,
} from './recitation-styles'

import {
  type BookAccount,
  type Entry,
  entry,
  describePage,
  getPassage,
  loadPage,
  requestPages,
} from './enrolment'

const field =
  'grid gap-1 min-w-0 [&_input]:min-h-11 [&_input]:min-w-0 [&_input]:rounded-sm [&_input]:border [&_input]:border-solid [&_input]:border-book-rule [&_input]:bg-book-paper [&_input]:px-2 [&_input]:font-book-mono [&_input]:text-base [&_input]:text-book-ink'

type SavePage = (record: Entry) => Promise<void>

function Passage({
  record,
  onSave,
  setPending,
}: {
  readonly record: Entry
  readonly onSave: SavePage
  readonly setPending: (pending: boolean) => void
}) {
  const [first, setFirst] = useState(record.first_aayah.join(':'))
  const [last, setLast] = useState(record.last_aayah.join(':'))
  const [status, setStatus] = useState<
    'editing' | 'saving' | 'failed' | 'invalid'
  >('editing')

  async function save() {
    setPending(true)
    setStatus('saving')
    try {
      const passage = await getPassage(record, first, last)
      if (!passage) {
        setStatus('invalid')
        return
      }

      await onSave(passage)
    } catch {
      setStatus('failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <p className={meta}>{describePage(record)}</p>
      <label className={field}>
        First aayah
        <input
          disabled={status === 'saving'}
          value={first}
          onChange={(event) => setFirst(event.target.value)}
        />
      </label>
      <label className={field}>
        Last aayah
        <input
          disabled={status === 'saving'}
          value={last}
          onChange={(event) => setLast(event.target.value)}
        />
      </label>
      {status === 'invalid' && (
        <p role="alert">
          Enter a valid range in surah:aayah order that includes part of page{' '}
          {record.page}.
        </p>
      )}
      <p>Memorise today · {record.start_date}</p>
      {status === 'failed' && (
        <p role="alert">Couldn’t confirm the save. Retry to check your page.</p>
      )}
      <button
        type="button"
        className={primaryButton}
        disabled={status === 'saving'}
        onClick={save}
      >
        <Icon name={status === 'failed' ? 'retry' : 'play'} />
        {status === 'failed'
          ? 'Retry save'
          : status === 'saving'
            ? 'Saving…'
            : 'Start today'}
      </button>
    </>
  )
}

function NewPage({
  onSave,
  onBack,
}: {
  readonly onSave: SavePage
  readonly onBack: () => void
}) {
  const [choice, setChoice] = useState<MushafSourceChoice>('tarteel')
  const [page, setPage] = useState('')
  const [pending, setPending] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  const [record, setRecord] = useState<Entry>()
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => heading.current?.focus(), [])

  useEffect(() => {
    const controller = new AbortController()
    if (validPage(Number(page))) {
      loadPage(choice, Number(page), controller.signal)
        .then((value) => {
          if (!controller.signal.aborted) setRecord(value)
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true)
        })
    }

    return () => controller.abort()
  }, [choice, page])

  return (
    <>
      <button
        type="button"
        className={backButton}
        aria-label="Back to Today"
        disabled={pending}
        onClick={onBack}
      >
        <Icon name="back" /> Today
      </button>
      <h2 className={viewHeading} ref={heading} tabIndex={-1}>
        New page
      </h2>
      <fieldset
        disabled={pending}
        className="m-0 grid min-w-0 max-w-md gap-4 border-0 p-0 pt-4"
      >
        <MushafSourceSelect
          studyEditions
          value={choice}
          onChange={(value) => {
            setChoice(value)
            setFailed(false)
            setRecord(undefined)
          }}
        />
        <label className={field}>
          Page
          <input
            type="number"
            min="1"
            max={pageCount}
            value={page}
            onChange={(event) => {
              setPage(event.target.value)
              setRecord(undefined)
              setFailed(false)
            }}
          />
        </label>
        {page && !validPage(Number(page)) && (
          <p role="alert">Enter a page from 1 to {pageCount}.</p>
        )}
        {failed && (
          <p role="alert">Couldn’t load this page. Enter the page again.</p>
        )}
        {record && (
          <Passage record={record} onSave={onSave} setPending={setPending} />
        )}
      </fieldset>
    </>
  )
}

function pageKey(record: Entry) {
  return describePage(record) + record.start_date
}

function WeeklyCalendar({
  pages,
  selected,
  onSelect,
  focusRow,
}: {
  readonly pages: readonly Entry[]
  readonly selected: Entry
  readonly onSelect: (record: Entry) => void
  readonly focusRow: boolean
}) {
  const row = useRef<HTMLButtonElement>(null)
  const today = new Date().toLocaleDateString('sv-SE')
  const schedule = buildSchedule(selected.start_date)
  const [anchor, setAnchor] = useState(() =>
    schedule.some((day) => day.date === today) ? today : selected.start_date,
  )
  const due = schedule.find(
    (day) => day.activity === 'Recite' && day.date >= today,
  )
  const monday = getCalendarDate(
    anchor,
    -((new Date(anchor).getUTCDay() + 6) % 7),
  )
  const nextMonday = getCalendarDate(monday, 7)
  const week = Array.from({ length: 7 }, (_, index) =>
    getCalendarDate(monday, index),
  )
  const visible = pages
    .map((record) => ({
      record,
      days: week.map((day) => getPlannedDay(record.start_date, day)),
    }))
    .filter(({ days }) => days.some(Boolean))
  const dates = [...new Set(pages.map((record) => record.start_date))]

  function rowLabel(record: Entry) {
    const label = `Page ${record.page}`
    if (visible.filter((item) => item.record.page === record.page).length === 1)
      return label

    const edition =
      record.edition === 'qul-1421h' ? 'QUL 1421H' : 'Quran Foundation 1441H'

    return [
      label,
      edition,
      `${record.first_aayah.join(':')}–${record.last_aayah.join(':')}`,
    ].join(', ')
  }

  useLayoutEffect(() => {
    if (focusRow) row.current?.focus()
  }, [focusRow])

  return (
    <>
      {dates.length > 1 && (
        <label className="mt-3 grid w-fit gap-1">
          Memorisation date
          <select
            className="min-h-11 bg-book-paper px-2 text-base text-book-ink"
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
              <option key={day}>{day}</option>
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
                  <time dateTime={day}>{day.slice(5)}</time>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map(({ record, days }) => (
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
                      {plan?.activity}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className={detail}>
        <h3 className={subheading}>{describePage(selected)}</h3>
        <p className={meta}>Day 1 · Memorisation · {selected.start_date}</p>
        {due && <p className={meta}>Next due · {due.date}</p>}
      </section>
    </>
  )
}

export function AccountBook({ accountId, getToken }: BookAccount) {
  const queryClient = useAccountQueryClient()
  const book = queryOptions({
    queryKey: ['hifz-pages', accountId],
    queryFn: async ({ signal }) => {
      const response = await requestPages({ accountId, getToken }, { signal })

      return entry.array().parse(await response.json())
    },
  })
  const { data: pages, isError: failed } = useQuery(book, queryClient)
  const [adding, setAdding] = useState(false)
  const newPageButton = useRef<HTMLButtonElement>(null)
  const cancelled = useRef(false)

  useLayoutEffect(() => {
    if (!adding && cancelled.current) {
      newPageButton.current?.focus()
      cancelled.current = false
    }
  }, [adding])
  const [selection, setSelection] = useState<Entry>()
  const selected = selection ?? pages?.[0]

  if (failed)
    return <p role="alert">Couldn’t open your book. Reload to try again.</p>
  if (!pages) return <p role="status">Opening your book…</p>
  if (adding)
    return (
      <NewPage
        onBack={() => {
          cancelled.current = true
          setAdding(false)
        }}
        onSave={async (record) => {
          await requestPages({ accountId, getToken }, { record })
          queryClient.setQueryData(book.queryKey, [
            record,
            ...pages.filter((page) => pageKey(page) !== pageKey(record)),
          ])
          setSelection(record)
          setAdding(false)
        }}
      />
    )

  return (
    <>
      <h2 className={viewHeading}>Today</h2>
      {pages.length === 0 && <p>No pages in your book yet</p>}
      {selected && (
        <WeeklyCalendar
          pages={pages}
          selected={selected}
          onSelect={setSelection}
          focusRow={Boolean(selection)}
        />
      )}
      <button
        type="button"
        className={primaryButton}
        ref={newPageButton}
        onClick={() => setAdding(true)}
      >
        <Icon name="add" /> New page
      </button>
    </>
  )
}
