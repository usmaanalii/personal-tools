import { Icon } from '@scratch-pages/ui'
import { useState, useLayoutEffect, useRef, type Ref } from 'react'
import { canRestoreFormFocus } from '../src/components/form-focus'
import type { UseMutationResult } from '@tanstack/react-query'
import {
  type BookPage,
  type Reading,
  type CompletedEntry,
  describePage,
  entry,
  getCompletion,
  hasRepeatedPassage,
  pageKey,
} from './enrolment'
import {
  disclosure,
  backButton,
  primaryButton,
  panel,
  viewHeading,
} from './recitation-styles'
import { chapters } from '../src/features/mushaf/surah-names'
import { getAssignedPassage } from './practice-passages'
import { DailyPages } from './calendar/daily-pages'
import { ReadingLink, dueLabel } from './reading-link'
import { readingTime } from './reading-insights'
import { mistakeLabel } from './practice'
import { ReadingForm } from './reading-form'
import { PagePreview } from './passage-preview'
import { PassageExcerpt } from './passage-excerpt'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { buildPageSchedule, getCalendarDate } from './schedule'
import { formatBookDate } from './book-date'
import { surahNames } from '../src/features/mushaf/surah-names'

export type CompletionSave = UseMutationResult<void, Error, CompletedEntry>

function focusRetry(button: HTMLButtonElement | null) {
  if (button?.form && canRestoreFormFocus(button.form)) button.focus()
}

function getAction(status: CompletionSave['status']) {
  if (status === 'pending') return 'Saving…'
  if (status === 'error') return 'Retry save'

  return 'Complete'
}

// The save timestamp only orders entries. It never supplies a recitation time.
function loggedAt(read: Reading) {
  const stamp = read.recorded_at ?? read.recited_at
  return stamp ? Date.parse(stamp) : 0
}

function getDueStatus(date: string, today: string) {
  if (date < today) return 'Overdue'
  if (date === today) return 'Due today'

  return 'Recite'
}

export function getNextDue(
  record: BookPage,
  schedule: ReturnType<typeof buildPageSchedule>,
  today: string,
) {
  return schedule.find(
    (day) =>
      day.activity === 'Recite' &&
      day.date >= today &&
      !getCompletion(record, day.date),
  )
}

export function getRecitationStatus(
  record: BookPage,
  date: string,
  today: string,
) {
  const read = getCompletion(record, date)

  if (!read) return getDueStatus(date, today)

  const unit = read.mistakes === 1 ? 'mistake' : 'mistakes'

  return (
    <>
      <span>
        Completed&nbsp;·{' '}
        {read.mistakes === null
          ? 'Mistakes not recorded'
          : `${read.mistakes}\u00a0${unit}`}
      </span>

      <time
        className="block whitespace-nowrap text-xs text-book-muted"
        dateTime={read.completed_date}
      >
        {formatBookDate(read.completed_date)}
      </time>
    </>
  )
}

export function Recitations({
  heading,
  picked,
  setPicked,
  pages,
  today,
  save,
  onSaved,
}: {
  readonly picked: string
  readonly setPicked: (id: string) => void
  readonly heading: Ref<HTMLHeadingElement>
  readonly pages: readonly BookPage[]
  readonly today: string
  readonly save: CompletionSave
  readonly onSaved: (record: BookPage, date: string) => void
}) {
  const client = useAccountQueryClient()
  const tomorrow = getCalendarDate(today, 1)
  const readings = [...pages]
    .sort((a, b) => a.page - b.page)
    .flatMap((record) => {
      const repeated = hasRepeatedPassage(pages, record)

      return buildPageSchedule(record, today)
        .filter((day) => day.activity === 'Recite' && day.date <= tomorrow)
        .filter((day) => !getCompletion(record, day.date))
        .map(({ date }) => ({ record, date, repeated }))
    })

  const recitations = readings.filter(({ date }) => date <= today)
  const upcoming = readings.filter(({ date }) => date === tomorrow)
  const completed = pages
    .flatMap((page) =>
      page.completions
        .filter((item) => item.completed_date === today)
        .map((read) => ({ page, read })),
    )
    .sort(
      (a, b) =>
        loggedAt(b.read) - loggedAt(a.read) ||
        b.read.scheduled_date.localeCompare(a.read.scheduled_date),
    )
  const read = pages.reduce(
    (sum, page) => sum + Number(Boolean(getCompletion(page, today))),
    0,
  )
  const total = read + recitations.filter((item) => item.date === today).length
  const savedPage = save.isSuccess
    ? pages.find((page) => pageKey(page) === pageKey(save.variables))
    : undefined
  const saved =
    savedPage &&
    save.variables &&
    getCompletion(savedPage, save.variables.scheduled_date)
  const activate = useRef(false)
  useLayoutEffect(() => {
    if (picked && activate.current) {
      activate.current = false
      document.getElementById('active-reading')?.focus()
    }
  }, [picked])
  const [visited, setVisited] = useState<string[]>([])
  const current =
    recitations.find(({ record, date }) => pageKey(record) + date === picked) ??
    recitations.find((item) => item.date === today) ??
    recitations[0]
  function queue(title: string, items: typeof recitations) {
    if (!items.length) return null
    return (
      <details className="border-0 border-b border-solid border-book-rule">
        <summary className={disclosure}>
          {title}

          <span className="float-end text-sm font-normal text-book-muted">
            {items.length} {items.length === 1 ? 'reading' : 'readings'}
          </span>
        </summary>

        {items.map(({ record, date, repeated }) => {
          const key = pageKey(record) + date
          return (
            <button
              disabled={save.isPending}
              key={key}
              type="button"
              className={`${backButton} mt-0! w-full flex-wrap justify-between text-start text-sm!`}
              onClick={(e) => {
                setVisited((old) => [
                  ...new Set([
                    ...old,
                    ...(current
                      ? [pageKey(current.record) + current.date]
                      : []),
                    key,
                  ]),
                ])
                activate.current = true
                setPicked(key)
                e.currentTarget.closest('details')?.removeAttribute('open')
              }}
            >
              <span>
                {describePage(record)}

                {repeated &&
                  ` · Started ${formatBookDate(record.start_date, 'full')}`}
              </span>

              <span>{formatBookDate(date)}</span>
            </button>
          )
        })}
      </details>
    )
  }

  return (
    <>
      <details open>
        <summary className="mt-4 min-h-11 cursor-pointer">
          <h2
            ref={heading}
            tabIndex={-1}
            className={`${viewHeading} inline mt-0!`}
          >
            <span>Today</span>
          </h2>

          <span className="float-end font-sans text-sm font-semibold tracking-normal text-book-muted">
            {`Scheduled · ${read} of ${total}`}
          </span>
        </summary>

        <time dateTime={today} className="block text-book-muted">
          {formatBookDate(today, 'full')}
        </time>

        <div role="status" aria-atomic="true">
          {saved && savedPage && (
            <div className="mt-3 flex items-center justify-between gap-2 bg-book-wash px-3 text-sm text-book-ink">
              <strong>
                Page {savedPage.page} saved · {mistakeLabel(saved.mistakes)}
              </strong>

              <ReadingLink page={savedPage} read={saved} editing>
                Edit
              </ReadingLink>
            </div>
          )}
        </div>

        <section aria-label="Recitations" className="mt-4">
          {recitations.length === 0 && <p>No outstanding recitations.</p>}

          <ul className="m-0 list-none p-0">
            {recitations.map(({ record, date, repeated }) => {
              const open = current?.record === record && current.date === date
              if (!open && !visited.includes(pageKey(record) + date))
                return null
              const passage = describePage(record)
              const label = `${passage}, started ${record.start_date}, scheduled ${date}`
              const active =
                save.variables?.scheduled_date === date &&
                pageKey(save.variables) === pageKey(record)
              const status = active ? save.status : 'idle'
              const action = getAction(status)

              return (
                <li
                  key={pageKey(record) + date}
                  hidden={!open}
                  id={open ? 'active-reading' : undefined}
                  tabIndex={-1}
                  className={panel}
                >
                  <ReadingForm
                    label={label}
                    scheduled={date}
                    record={record}
                    disabled={save.isPending}
                    onComplete={(form, result) => {
                      save.mutate(
                        {
                          ...entry.parse(record),
                          scheduled_date: date,

                          ...result,
                        },
                        {
                          onSuccess: () => {
                            if (
                              canRestoreFormFocus(form) ||
                              form.parentElement === document.activeElement
                            )
                              onSaved(record, date)
                          },
                        },
                      )
                    }}
                    submit={
                      <button
                        type="submit"
                        ref={status === 'error' ? focusRetry : undefined}
                        className={primaryButton}
                        disabled={save.isPending}
                        aria-label={`${action} ${label}`}
                      >
                        <Icon name={status === 'error' ? 'retry' : 'check'} />{' '}
                        {action}
                      </button>
                    }
                  >
                    <div className="grid w-full gap-1">
                      <div className="flex items-center justify-between font-bold">
                        <PagePreview record={record} />

                        <bdi dir="rtl" lang="ar" className="text-xl">
                          {surahNames[record.first_aayah[0] - 1]}
                        </bdi>
                      </div>

                      <small className="text-book-muted">
                        {chapters[record.first_aayah[0] - 1]} ·{' '}
                        {getAssignedPassage(record)}
                      </small>

                      <PassageExcerpt record={record} client={client} />

                      {repeated && (
                        <span className="text-book-muted">
                          Started {formatBookDate(record.start_date, 'full')}
                        </span>
                      )}

                      {date < today && (
                        <span className="font-book-mono">
                          <time dateTime={date}>{formatBookDate(date)}</time>

                          <strong className="ms-3 text-book-mark">
                            {getDueStatus(date, today)}
                          </strong>
                        </span>
                      )}
                    </div>

                    {status === 'error' && (
                      <p role="alert" className="m-0 w-full text-book-mark">
                        Couldn’t confirm this recitation. Retry to check the
                        saved count.
                      </p>
                    )}
                  </ReadingForm>
                </li>
              )
            })}
          </ul>

          {queue(
            'Up next',
            recitations.filter(
              (item) => item !== current && item.date === today,
            ),
          )}

          {queue(
            'Overdue',
            recitations.filter((item) => item !== current && item.date < today),
          )}

          {completed.length > 0 && (
            <details
              open={!recitations.length}
              className="border-0 border-b border-solid border-book-rule [&>button]:bg-book-paper [&>button]:hover:bg-book-wash [&>button]:py-3 [&>button+button]:border-t [&>button+button]:border-solid [&>button+button]:border-book-rule"
            >
              <summary className={disclosure}>
                <span>Completed today</span>

                <span className="float-end text-sm font-normal text-book-muted">
                  {completed.length}{' '}
                  {completed.length === 1 ? 'reading' : 'readings'}
                </span>
              </summary>

              {completed.map(({ page, read }) => {
                const detail = [readingTime(read), dueLabel(read)]
                  .filter(Boolean)
                  .join(' · ')
                return (
                  <ReadingLink
                    page={page}
                    read={read}
                    key={pageKey(page) + read.scheduled_date}
                  >
                    <Icon name="check" />

                    <span className="me-auto">
                      <strong className="block font-book-slab text-base">
                        Page {page.page} · {chapters[page.first_aayah[0] - 1]}
                      </strong>

                      {pages.filter((p) => p.page === page.page).length > 1 && (
                        <span className="block">
                          {getAssignedPassage(page)}

                          {hasRepeatedPassage(pages, page) &&
                            ` · Started ${formatBookDate(page.start_date, 'full')}`}
                        </span>
                      )}

                      {detail && (
                        <span className="block text-book-muted">{detail}</span>
                      )}
                    </span>

                    <span>
                      {read.mistakes === 0
                        ? 'No mistakes'
                        : mistakeLabel(read.mistakes)}
                    </span>
                  </ReadingLink>
                )
              })}
            </details>
          )}
        </section>
      </details>

      <section aria-labelledby="tomorrow">
        <details>
          <summary className={disclosure}>
            <h2 id="tomorrow" className="m-0 inline font-book-slab text-base">
              Tomorrow
            </h2>

            <span className="float-end font-sans text-sm font-semibold tracking-normal text-book-muted">
              {upcoming.length} {upcoming.length === 1 ? 'page' : 'pages'}
            </span>
          </summary>

          <time dateTime={tomorrow} className="block text-book-muted">
            {formatBookDate(tomorrow, 'full')}
          </time>

          {upcoming.length ? (
            <DailyPages readings={upcoming} />
          ) : (
            <p>No recitations scheduled.</p>
          )}
        </details>
      </section>
    </>
  )
}
