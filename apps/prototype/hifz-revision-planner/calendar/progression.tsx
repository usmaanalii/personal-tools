import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogClose,
  IconButton,
} from '@scratch-pages/ui'
import { useRef, useState } from 'react'
import { getNextDue, getRecitationStatus } from '../recitations'
import { PassageHistory } from '../passage-history'
import {
  type BookPage,
  describePage,
  getCompletion,
  pageKey,
} from '../enrolment'
import {
  gridButton,
  detail,
  subheading,
  ledgerTable,
  scrollTable,
  tableScroller,
} from '../recitation-styles'
import {
  buildPageSchedule,
  getGraduation,
  getPlannedGraduation,
  getToday,
  stages,
} from '../schedule'
import { SurahRows } from './surah-rows'

const columns = ['', ...stages.map(({ name }) => name)]

export function Graduated({
  pages,
  today = getToday(),
}: {
  readonly pages: readonly BookPage[]
  readonly today?: string
}) {
  const records = pages.flatMap((page) => {
    const final = getGraduation(page, today)

    if (!final) return []

    const next = page.cycleStart
      ? getNextDue(page, buildPageSchedule(page, today), today)
      : undefined

    return [{ page, date: final.date, next }]
  })

  if (!records.length) return null

  return (
    <section className={detail} aria-label="Graduated">
      <h3 className={subheading}>Graduated</h3>

      {records.map(({ page, date, next }) => (
        <article
          key={pageKey(page)}
          aria-label={`${describePage(page)}, started ${page.start_date}`}
          className="grid justify-items-start gap-1 border-0 border-b border-solid border-book-rule py-3"
        >
          <strong>{describePage(page)}</strong>

          {next && (
            <span className="font-bold text-book-mark">
              Next revision · {formatBookDate(next.date, 'weekday')}
            </span>
          )}

          <span>Started · {formatBookDate(page.start_date, 'full')}</span>

          <span>Graduated · {formatBookDate(date, 'full')}</span>

          <PassageHistory page={page} />
        </article>
      ))}
    </section>
  )
}

function getStageStatus(
  record: BookPage,
  days: ReturnType<typeof buildPageSchedule>,
  today: string,
) {
  if (days.every((day) => day.date > today)) return 'Future'
  if (days.some((day) => day.date === today)) return 'Current'

  return days.some(
    (day) => day.activity === 'Recite' && !getCompletion(record, day.date),
  )
    ? 'Overdue'
    : 'Complete'
}

export function Progression({
  pages,
  today = getToday(),
  selected,
  onSelect,
}: {
  readonly pages: readonly BookPage[]
  readonly today?: string
  readonly selected: BookPage
  readonly onSelect: (record: BookPage) => void
}) {
  const origin = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  function showReadings(record: BookPage, button: HTMLButtonElement) {
    origin.current = button
    onSelect(record)
    setOpen(true)
  }

  const rows = pages.map((record) => ({
    record,
    schedule: buildPageSchedule(record, today),
  }))

  return (
    <>
      <table
        className="w-full border-collapse text-start"
        aria-label="Active pages"
      >
        <SurahRows rows={rows} columns={1}>
          {({ record, schedule }) => {
            const stage =
              schedule.find((day) => day.date === today)?.stage ||
              'Consolidation'
            const joins = getPlannedGraduation(record)
            const due = getNextDue(record, schedule, today)
            const next = due
              ? formatBookDate(due.date, 'weekday')
              : 'No upcoming readings'

            return (
              <tr key={pageKey(record)}>
                <td className="border-0 border-b border-solid border-book-rule">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={(event) =>
                      showReadings(record, event.currentTarget)
                    }
                    className="flex w-full cursor-pointer flex-wrap items-baseline justify-between gap-2 border-0 bg-transparent px-2 py-4 text-book-ink hover:bg-book-wash"
                  >
                    <strong className="font-book-slab text-base">
                      Page {record.page}
                    </strong>

                    <span className="text-sm text-book-muted">
                      {stage} ·{' '}
                      {joins
                        ? `Enters ${formatBookDate(joins.date, 'weekday')}`
                        : next}
                    </span>
                  </button>
                </td>
              </tr>
            )
          }}
        </SurahRows>
      </table>

      <details>
        <summary className="cursor-pointer py-4 font-book-slab font-bold">
          All stages
        </summary>

        <section
          className={`${tableScroller} scroll-ps-16 scroll-pe-1`}
          aria-label="Stage columns"
        >
          <table className={scrollTable}>
            <caption className="sr-only">Page progression</caption>

            <thead>
              <tr>
                <th scope="col">Page</th>

                {columns.map((stage) => (
                  <th scope="col" key={stage}>
                    {stage || 'Consolidation'}
                  </th>
                ))}
              </tr>
            </thead>

            <SurahRows rows={rows} columns={columns.length + 1}>
              {({ record, schedule }) => {
                const label = pages.some(
                  (other) => other !== record && other.page === record.page,
                )
                  ? `${describePage(record)}, started ${record.start_date}`
                  : `Page ${record.page}`

                return (
                  <tr
                    key={pageKey(record)}
                    data-selected={record === selected}
                    className="data-[selected=true]:[--book-row:var(--color-book-wash)]"
                  >
                    <th scope="row">
                      <button
                        type="button"
                        className={gridButton}
                        aria-label={label}
                        aria-pressed={record === selected}
                        onClick={() => onSelect(record)}
                      >
                        {record.page}
                      </button>
                    </th>

                    {columns.map((stage) => {
                      const days = schedule.filter((day) => day.stage === stage)
                      const status = getStageStatus(record, days, today)
                      const start = days[0]?.date

                      if (!start) throw new Error('Missing stage start')

                      const cellLabel = `${label}, ${stage || 'Consolidation'}, ${status}, ${start}`

                      return (
                        <td
                          key={stage}
                          aria-label={cellLabel}
                          data-status={status}
                          className="whitespace-nowrap data-[status=Current]:bg-book-wash data-[status=Current]:font-bold data-[status=Overdue]:text-book-mark data-[status=Future]:text-book-muted"
                        >
                          <button
                            type="button"
                            className={`${gridButton} font-normal! in-data-[status=Current]:font-bold!`}
                            aria-haspopup="dialog"
                            onFocus={(event) =>
                              event.currentTarget.scrollIntoView({
                                block: 'nearest',
                                inline: 'nearest',
                              })
                            }
                            onClick={(event) =>
                              showReadings(record, event.currentTarget)
                            }
                          >
                            <span className="sr-only">
                              {label}, {stage || 'Consolidation'},
                            </span>{' '}
                            {status}{' '}
                            <time className="block text-sm" dateTime={start}>
                              {formatBookDate(start)}
                            </time>
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                )
              }}
            </SurahRows>
          </table>
        </section>
      </details>

      <DialogRoot open={open} onOpenChange={setOpen}>
        <DialogContent
          className="bg-book-paper! text-book-ink! px-3 pb-3"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            origin.current?.focus()
          }}
        >
          <PageReadings record={selected} today={today} />
        </DialogContent>
      </DialogRoot>
    </>
  )
}

function PageReadings({
  record,
  today,
}: {
  readonly record: BookPage
  readonly today: string
}) {
  const schedule = buildPageSchedule(record, today)
  const due = getNextDue(record, schedule, today)

  return (
    <>
      <header className="sticky top-0 flex items-center justify-between gap-2 bg-book-paper py-2">
        <DialogTitle className="m-0! font-book-slab! text-lg! text-book-ink!">
          {describePage(record)}
        </DialogTitle>

        <DialogClose asChild>
          <IconButton icon="close" label="Close page details" />
        </DialogClose>
      </header>

      <p className="mt-0">
        Started · {formatBookDate(record.start_date, 'full')}
      </p>

      <p className="font-bold text-book-mark">
        {due
          ? `Next due · ${formatBookDate(due.date)}`
          : 'No upcoming recitations'}
      </p>

      <table className={ledgerTable}>
        <thead>
          <tr>
            <th scope="col">Due date</th>

            <th scope="col">Recitation</th>
          </tr>
        </thead>

        <tbody>
          {schedule
            .filter((day) => day.activity === 'Recite')
            .map((day) => (
              <tr key={day.date}>
                <th scope="row">
                  <time dateTime={day.date}>{formatBookDate(day.date)}</time>

                  <span className="block text-xs font-normal text-book-muted">
                    {day.stage || 'Consolidation'}
                  </span>
                </th>

                <td>{getRecitationStatus(record, day.date, today)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </>
  )
}
import { formatBookDate } from '../book-date'
