import { BookDetails } from '../book-details'
import { useRevisionDay } from '../revision-deadline'
import { formatBookDate } from '../book-date'
import {
  chapters,
  surahNames,
} from '@prototype/src/features/mushaf/surah-names'
import { PracticeLog, type PracticeSave } from '../practice-log'
import { intervalsFor, readingTime } from '../reading-insights'
import { mistakeLabel } from '../practice'
import { PageFuture } from './future'
import { PagePreview } from '../passage-preview'
import { SalahHistory } from '../salah-history'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogClose,
  IconButton,
} from '@scratch-pages/ui'
import { ReadingActions, ReadingLink, dueLabel } from '../reading-link'
import { useContext, useRef, useState } from 'react'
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
  tabButton,
  field,
  disclosure,
  dialogSummary,
  sectionSummary,
  bookSection,
  panel,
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
  stages,
} from '../schedule'
import { SurahRows } from './surah-rows'

const columns = ['', ...stages.map(({ name }) => name)]

function Graduated({
  pages,
  save,
}: {
  readonly pages: readonly BookPage[]
  readonly save: PracticeSave
}) {
  const { today } = useRevisionDay()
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

          <LatestPractice record={page} save={save} />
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

function LatestPractice({
  record,
  save,
}: {
  readonly record: BookPage
  readonly save: PracticeSave
}) {
  const latest = intervalsFor(record).at(-1)?.read
  return latest ? <PracticeLog page={record} read={latest} save={save} /> : null
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\p{M}’' -]/gu, '')
}

export function AllPages({
  pages,
  selected,
  onSelect,
  save,
}: {
  readonly pages: readonly BookPage[]
  readonly selected: BookPage | undefined
  readonly onSelect: (page: BookPage) => void
  readonly save: PracticeSave
}) {
  const { today } = useRevisionDay()
  const active = pages.filter((p) => !getGraduation(p, today))
  const [archive, setArchive] = useState(!active.length)
  const [query, setQuery] = useState('')
  const filtered = pages.filter((page) => {
    const number = page.first_aayah[0] - 1
    return [String(page.page), chapters[number], surahNames[number]].some(
      (label) => label && normalize(label).includes(normalize(query.trim())),
    )
  })
  const matching = filtered.filter(
    (p) => Boolean(getGraduation(p, today)) === archive,
  )
  const current = matching.find((p) => p === selected) ?? matching[0]
  return (
    <>
      <div className="flex gap-4">
        {['Active', 'Graduated'].map((title, index) => (
          <button
            type="button"
            key={title}
            className={tabButton}
            aria-current={archive === Boolean(index) ? 'page' : undefined}
            onClick={() => setArchive(Boolean(index))}
          >
            {title} · {index ? pages.length - active.length : active.length}
          </button>
        ))}
      </div>

      <label className={`${field} my-4`}>
        <span className="sr-only">Find a page or surah</span>

        <input
          type="search"
          value={query}
          placeholder="Find a page or surah"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      {!current ? (
        <p>No matching pages.</p>
      ) : archive ? (
        <Graduated pages={matching} save={save} />
      ) : (
        <Progression
          save={save}
          pages={matching}
          selected={current}
          onSelect={onSelect}
        />
      )}
    </>
  )
}

function Progression({
  save,
  pages,
  selected,
  onSelect,
}: {
  readonly pages: readonly BookPage[]
  readonly save: PracticeSave
  readonly selected: BookPage
  readonly onSelect: (record: BookPage) => void
}) {
  const { today } = useRevisionDay()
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
            const due = schedule.find(
              (day) =>
                day.activity === 'Recite' && !getCompletion(record, day.date),
            )
            const next = due
              ? due.date === today
                ? 'Today'
                : (due.date < today ? 'Overdue · ' : '') +
                  formatBookDate(due.date, 'weekday')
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
                      {pages.filter((p) => p.page === record.page).length >
                        1 && (
                        <small className="block font-normal">
                          {record.first_aayah.join(':')}–
                          {record.last_aayah.join(':')} ·{' '}
                          {formatBookDate(record.start_date)}
                        </small>
                      )}
                    </strong>

                    <span className="text-sm text-book-muted">
                      <span className="sr-only">{stage} · </span>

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

      <BookDetails section="compare" className={bookSection}>
        <summary className={sectionSummary}>Compare stages</summary>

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
      </BookDetails>

      <DialogRoot open={open} onOpenChange={setOpen}>
        <DialogContent
          className="book-dialog bg-book-paper! text-book-ink! px-3 pb-3"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            origin.current?.focus()
          }}
        >
          <PageReadings record={selected} today={today} save={save} />
        </DialogContent>
      </DialogRoot>
    </>
  )
}

function PageReadings({
  save,
  record,
  today,
}: {
  readonly record: BookPage
  readonly save: PracticeSave
  readonly today: string
}) {
  const schedule = buildPageSchedule(record, today)
  const actions = useContext(ReadingActions)
  const overdue = schedule.find(
    (day) =>
      day.date < today &&
      day.activity === 'Recite' &&
      !getCompletion(record, day.date),
  )
  const due = getNextDue(record, schedule, today)
  const stage = schedule.find((item) => item.date === today)?.stage ?? ''
  const index = columns.indexOf(stage)
  const next = schedule.find((item) => item.date > today && item.begins)
  const recent = intervalsFor(record).reverse()
  function reading({ read }: (typeof recent)[number]) {
    return (
      <ReadingLink key={read.scheduled_date} page={record} read={read}>
        <span className="me-auto">
          {formatBookDate(read.completed_date, 'weekday')} {readingTime(read)}
          {dueLabel(read) && (
            <small className="block text-book-muted">{dueLabel(read)}</small>
          )}
        </span>

        <span>{mistakeLabel(read.mistakes)}</span>
      </ReadingLink>
    )
  }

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

      <div className={panel}>
        {overdue && actions && (
          <button
            className={`${tabButton} text-book-mark! underline underline-offset-4`}
            type="button"
            onClick={() => actions.start(record, overdue.date)}
          >
            Read overdue · {formatBookDate(overdue.date)}
          </button>
        )}

        <p className="font-book-slab text-xl font-bold text-book-mark">
          {due
            ? `Next due · ${formatBookDate(due.date)}`
            : 'No upcoming recitations'}
        </p>

        <strong>
          {stage
            ? `Stage ${stage} · ${index} of ${stages.length}`
            : 'Consolidation'}
        </strong>

        <div className="my-3 flex gap-1" aria-hidden="true">
          {stages.map(({ name }, i) => (
            <span
              key={name}
              className={`h-1 flex-1 ${i + 1 === index ? 'bg-book-mark' : i < index ? 'bg-book-ink' : 'bg-book-square'}`}
            />
          ))}
        </div>

        {next && (
          <small>
            Stage {next.stage} starts on {formatBookDate(next.date)}.
          </small>
        )}
      </div>

      <PagePreview record={record} />

      {!!recent.length && (
        <>
          <h3 className={subheading}>Recent readings</h3>

          {recent.slice(0, 2).map(reading)}

          {recent.length > 2 && (
            <details>
              <summary className={disclosure}>View all</summary>

              {recent.slice(2).map(reading)}
            </details>
          )}

          <SalahHistory page={record} />
        </>
      )}

      <PassageHistory page={record} />

      <details>
        <summary className={dialogSummary}>Future readings</summary>

        <PageFuture record={record} from={today} />
      </details>

      <details>
        <summary className={dialogSummary}>All stages</summary>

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
      </details>

      <LatestPractice record={record} save={save} />
    </>
  )
}
