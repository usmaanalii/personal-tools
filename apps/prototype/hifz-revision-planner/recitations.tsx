import { Icon } from '@scratch-pages/ui'
import type { Ref } from 'react'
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
  detail,
  primaryButton,
  subheading,
  viewHeading,
} from './recitation-styles'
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
  const total = read + recitations.length

  return (
    <>
      <details open>
        <summary className="mt-4 min-h-11 cursor-pointer">
          <h2 ref={heading} tabIndex={-1} className={viewHeading}>
            Today
          </h2>
        </summary>

        <time dateTime={today} className="block text-book-muted">
          {formatBookDate(today, 'full')}
        </time>

        <section aria-label="Recitations" className={detail}>
          <div className="flex justify-between items-baseline">
            <h3 className={subheading}>To recite</h3>

            {total > 0 && (
              <span className="font-bold text-book-muted">
                {read} of {total} read
              </span>
            )}
          </div>

          {recitations.length === 0 && <p>No outstanding recitations.</p>}

          <ul className="m-0 list-none p-0">
            {recitations.map(({ record, date, repeated }) => {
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
                  className="mt-3 border-0 border-y border-s-3 border-solid border-book-ink border-s-book-mark bg-book-paper p-4"
                >
                  <ReadingForm
                    label={label}
                    record={record}
                    disabled={save.isPending}
                    onComplete={(form, result) => {
                      save.mutate(
                        {
                          ...entry.parse(record),
                          scheduled_date: date,
                          completed_date: today,
                          ...result,
                        },
                        {
                          onSuccess: () => {
                            if (canRestoreFormFocus(form)) onSaved(record, date)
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

                      <PassageExcerpt record={record} client={client} />

                      {repeated && (
                        <span className="text-book-muted">
                          Started {formatBookDate(record.start_date, 'full')}
                        </span>
                      )}

                      <span className="font-book-mono">
                        <time dateTime={date}>{formatBookDate(date)}</time>

                        <strong className="ms-3 text-book-mark">
                          {getDueStatus(date, today)}
                        </strong>
                      </span>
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
        </section>
      </details>

      <section aria-labelledby="tomorrow">
        <details open>
          <summary className="mt-4 min-h-11 cursor-pointer">
            <h2 id="tomorrow" className={viewHeading}>
              Tomorrow
            </h2>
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
