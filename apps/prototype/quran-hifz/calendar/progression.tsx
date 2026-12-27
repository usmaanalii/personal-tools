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
  getGraduation,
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
import { buildSchedule, getToday, stages } from '../schedule'

const columns = ['', ...stages.map(({ name }) => name)]

export function Graduated({ pages }: { readonly pages: readonly BookPage[] }) {
  const records = pages.flatMap((page) => {
    const final = getGraduation(page)

    return final ? [{ page, date: final.completed_date }] : []
  })

  if (!records.length) return null

  return (
    <section className={detail} aria-label="Graduated">
      <h3 className={subheading}>Graduated</h3>

      {records.map(({ page, date }) => (
        <article
          key={pageKey(page)}
          aria-label={`${describePage(page)}, started ${page.start_date}`}
          className="grid justify-items-start gap-1 border-0 border-b border-solid border-book-rule py-3"
        >
          <strong>{describePage(page)}</strong>

          <span>Started · {page.start_date}</span>

          <span>Graduated · {date}</span>

          <PassageHistory page={page} />
        </article>
      ))}
    </section>
  )
}

function getStageStatus(
  record: BookPage,
  days: ReturnType<typeof buildSchedule>,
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
  selected,
  onSelect,
}: {
  readonly pages: readonly BookPage[]
  readonly selected: BookPage
  readonly onSelect: (record: BookPage) => void
}) {
  const today = getToday()
  const origin = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  return (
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

        <tbody>
          {pages.map((record) => {
            const schedule = buildSchedule(record.start_date)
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
                        onClick={(event) => {
                          origin.current = event.currentTarget
                          onSelect(record)
                          setOpen(true)
                        }}
                      >
                        <span className="sr-only">
                          {label}, {stage || 'Consolidation'},
                        </span>{' '}
                        {status}{' '}
                        <time className="block text-sm" dateTime={start}>
                          {start}
                        </time>
                      </button>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>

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
    </section>
  )
}

function PageReadings({
  record,
  today,
}: {
  readonly record: BookPage
  readonly today: string
}) {
  const schedule = buildSchedule(record.start_date)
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

      <p className="mt-0">Started · {record.start_date}</p>

      <p className="font-bold text-book-mark">
        {due ? `Next due · ${due.date}` : 'No upcoming recitations'}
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
                  <time dateTime={day.date}>{day.date}</time>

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
