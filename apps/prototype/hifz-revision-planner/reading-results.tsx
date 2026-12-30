import { useState } from 'react'
import { PassageExcerpt } from './passage-excerpt'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { formatBookDate } from './book-date'
import {
  type BookPage,
  describePage,
  pageKey,
  type Correction,
  type Reading,
} from './enrolment'
import { mistakeLabel } from './practice'
import { getAssignedPassage } from './practice-passages'
import { PracticeLog, type PracticeSave } from './practice-log'
import { AayahRows, PassageHistory } from './passage-history'
import { ReadingForm } from './reading-form'
import { TimeInsights } from './time-insights'
import { intervalsFor, readingTime, compareReadings } from './reading-insights'
import { surahNames } from '../src/features/mushaf/surah-names'
import {
  backButton,
  disclosure,
  panel,
  primaryButton,
  subheading,
} from './recitation-styles'
import { getCalendarDate, getGraduation, getToday } from './schedule'

export type EditReading = (
  page: BookPage,
  read: Reading,
  changes: Partial<Correction>,
) => Promise<void>

function CorrectionForm({
  page,
  read,
  edit,
}: {
  readonly page: BookPage
  readonly read: Reading
  readonly edit: EditReading
}) {
  const [state, setState] = useState<'idle' | 'editing' | 'pending' | 'error'>(
    'idle',
  )
  const pending = state === 'pending'
  if (state === 'idle')
    return (
      <button
        type="button"
        className={backButton}
        onClick={() => setState('editing')}
      >
        Edit reading
      </button>
    )
  return (
    <div className="w-full border-0 border-t border-solid border-book-rule pt-2">
      <ReadingForm
        initial={read}
        scheduled={read.scheduled_date}
        label={`Edit ${describePage(page)}`}
        record={page}
        disabled={pending}
        onComplete={async (_, changes) => {
          setState('pending')
          try {
            await edit(page, read, changes)
            setState('idle')
          } catch {
            setState('error')
          }
        }}
        submit={
          <button type="submit" disabled={pending} className={primaryButton}>
            {pending ? 'Saving…' : 'Save changes'}
          </button>
        }
      >
        <button
          type="button"
          className={backButton}
          disabled={pending}
          onClick={() => setState('idle')}
        >
          Cancel edit
        </button>

        {state === 'error' && (
          <p role="alert">
            Couldn’t confirm this change. Check your connection and try again.
          </p>
        )}
      </ReadingForm>
    </div>
  )
}

export function ReadingResults({
  pages,
  save,
  completed,
  edit,
}: {
  readonly completed: boolean
  readonly pages: readonly BookPage[]
  readonly save: PracticeSave
  readonly edit: EditReading
}) {
  const [history, setHistory] = useState(false)
  const client = useAccountQueryClient()
  const today = getToday()
  const results = pages
    .flatMap((page) => {
      const final = getGraduation(page)
      const intervals = intervalsFor(page)
      return intervals.map((interval, index) => {
        const { read } = interval
        const graduated = read === final?.read ? final.date : undefined
        const recent = read.completed_date >= getCalendarDate(today, -1)
        const latest = index === intervals.length - 1
        return {
          ...interval,
          page,
          graduated,
          latest,
          active: recent && latest && (read.mistakes ?? 0) >= 3,
          current: recent || graduated === today,
        }
      })
    })
    .sort(
      (a, b) =>
        compareReadings(b.read, a.read) ||
        a.page.page - b.page.page ||
        b.read.scheduled_date.localeCompare(a.read.scheduled_date),
    )
  const current = results.filter((item) => item.current)
  const earlier = results.filter((item) => !item.current)
  if (!results.length) return null

  function renderResult(
    {
      page,
      read,
      previous,
      practice,
      ambiguous,
      active,
      graduated,
      latest,
    }: (typeof results)[number],
    index: number,
  ) {
    const label = `${describePage(page)}, started ${page.start_date}, scheduled ${read.scheduled_date}`
    const marks = read.marks ?? []
    return (
      <details
        key={pageKey(page) + read.scheduled_date}
        open={index === 0}
        className="open:bg-book-paper border-0 border-t border-solid border-book-rule"
      >
        <summary className={disclosure}>
          <span className="inline-flex max-w-full flex-wrap items-baseline gap-x-2">
            <strong className={subheading}>Page {page.page}</strong>

            <span className="text-sm font-normal text-book-muted">
              {formatBookDate(read.completed_date)} {readingTime(read)}
            </span>

            <span>{mistakeLabel(read.mistakes)}</span>
          </span>
        </summary>

        <article aria-label={label} className={`${panel} grid gap-2`}>
          <div className="flex justify-between">
            <span>{getAssignedPassage(page)}</span>

            <bdi dir="rtl" lang="ar">
              {surahNames[page.first_aayah[0] - 1]}
            </bdi>
          </div>

          {active && <PassageExcerpt record={page} client={client} />}

          {graduated && (
            <strong>Graduated · {formatBookDate(graduated, 'full')}</strong>
          )}

          {previous && !ambiguous && (
            <span>
              Previously {mistakeLabel(previous.mistakes)} ·{' '}
              {formatBookDate(previous.completed_date)}
            </span>
          )}

          {practice.length > 0 && !ambiguous && (
            <div className="flex flex-wrap gap-x-4 text-sm text-book-muted">
              {practice.map((item) => (
                <span
                  key={
                    item.kind +
                    item.recited_date +
                    item.from_aayah +
                    '-' +
                    item.to_aayah
                  }
                >
                  {item.kind} · {formatBookDate(item.recited_date)}
                </span>
              ))}
            </div>
          )}

          {marks.length === 1 ? (
            <AayahRows page={page} marks={marks} />
          ) : (
            marks.length > 0 && (
              <details>
                <summary className={disclosure}>
                  <span>Marked words</span> · {marks.length}
                </summary>

                <AayahRows page={page} marks={marks} />
              </details>
            )
          )}

          <div className="flex flex-wrap justify-between">
            <PassageHistory page={page} selected={read} />

            <CorrectionForm page={page} read={read} edit={edit} />
          </div>

          {latest && (
            <PracticeLog page={page} read={read} save={save} suggest={active} />
          )}
        </article>
      </details>
    )
  }
  return (
    <section
      aria-label="Reading results"
      className="mb-3 border-0 border-y border-solid border-book-rule"
    >
      <details open={current.some((item) => item.active) || completed}>
        <summary className={disclosure}>
          <span>Reading results</span>

          <span className="float-end font-sans text-sm text-book-muted">
            {results.length} {results.length === 1 ? 'reading' : 'readings'}
          </span>
        </summary>

        {current.map(renderResult)}

        {earlier.length > 0 && (
          <details onToggle={(event) => setHistory(event.currentTarget.open)}>
            <summary className={disclosure}>
              <span>Earlier readings</span> · {earlier.length}
            </summary>

            {history && earlier.map(renderResult)}
          </details>
        )}

        <TimeInsights pages={pages} edit={edit} />
      </details>
    </section>
  )
}
