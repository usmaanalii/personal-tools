import { Icon } from '@scratch-pages/ui'
import { useState, useLayoutEffect, useRef, type Ref } from 'react'
import { canRestoreFormFocus } from '../src/components/form-focus'
import type { UseMutationResult } from '@tanstack/react-query'
import {
  type BookPage,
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
  pages,
  today,
  save,
  onSaved,
}: {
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
  const read = pages
    .flatMap((page) => page.completions)
    .filter((item) => item.completed_date === today).length
  const total = read + recitations.filter((item) => item.date === today).length
  const [picked, setPicked] = useState('')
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
          <h2 ref={heading} tabIndex={-1} className={`${viewHeading} mt-0!`}>
            <span>Today</span>

            <span
              aria-hidden="true"
              className="float-end font-sans text-sm font-semibold tracking-normal text-book-muted"
            >
              {`${read} of ${total} read`}
            </span>
          </h2>
        </summary>

        <time dateTime={today} className="block text-book-muted">
          {formatBookDate(today, 'full')}
        </time>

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
