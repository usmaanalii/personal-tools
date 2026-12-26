import { Icon } from '@scratch-pages/ui'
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
import { detail, field, primaryButton, subheading } from './recitation-styles'
import { buildSchedule } from './schedule'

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
        Completed&nbsp;· {read.mistakes}&nbsp;{unit}
      </span>

      <time
        className="block whitespace-nowrap text-xs text-book-muted"
        dateTime={read.completed_date}
      >
        {read.completed_date}
      </time>
    </>
  )
}

export function Recitations({
  pages,
  today,
  save,
  onSaved,
}: {
  readonly pages: readonly BookPage[]
  readonly today: string
  readonly save: CompletionSave
  readonly onSaved: (record: BookPage, date: string) => void
}) {
  const recitations = pages.flatMap((record) => {
    const repeated = hasRepeatedPassage(pages, record)

    return buildSchedule(record.start_date)
      .filter((day) => day.activity === 'Recite' && day.date <= today)
      .filter((day) => !getCompletion(record, day.date))
      .map(({ date }) => ({ record, date, repeated }))
  })

  return (
    <section aria-label="Recitations" className={detail}>
      <h3 className={subheading}>Recitations</h3>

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
              className="border-0 border-b border-solid border-book-rule py-3"
            >
              <form
                aria-label={label}
                className="flex flex-wrap items-end justify-between gap-2"
                onSubmit={(event) => {
                  event.preventDefault()

                  const form = event.currentTarget
                  const fields = new FormData(form)

                  save.mutate(
                    {
                      ...entry.parse(record),
                      scheduled_date: date,
                      completed_date: today,
                      mistakes: Number(fields.get('mistakes')),
                    },
                    {
                      onSuccess: () => {
                        if (canRestoreFormFocus(form)) onSaved(record, date)
                      },
                    },
                  )
                }}
              >
                <div className="grid gap-1">
                  <span>{passage}</span>

                  {repeated && (
                    <span className="text-book-muted">
                      Started {record.start_date}
                    </span>
                  )}

                  <span className="font-book-mono">
                    <time dateTime={date}>{date}</time>

                    <strong className="ms-3 text-book-mark">
                      {getDueStatus(date, today)}
                    </strong>
                  </span>
                </div>

                <div className="flex items-end gap-3">
                  <label className={field}>
                    Mistakes
                    <input
                      aria-label={`Mistakes for ${label}`}
                      disabled={save.isPending}
                      type="number"
                      name="mistakes"
                      min="0"
                      placeholder="0"
                      className="w-20"
                    />
                  </label>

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
                </div>

                {status === 'error' && (
                  <p role="alert" className="m-0 w-full text-book-mark">
                    Couldn’t confirm this recitation. Retry to check the saved
                    count.
                  </p>
                )}
              </form>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
