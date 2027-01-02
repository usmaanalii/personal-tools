import { BookDetails, useBookSection } from './book-details'
import { useRevisionDay } from './revision-deadline'
import { useLayoutEffect, useRef, useState } from 'react'
import { PassageExcerpt } from './passage-excerpt'
import { ReadingPractice } from './passage-preview'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { formatBookDate } from './book-date'
import {
  type BookPage,
  describePage,
  pageKey,
  hasRepeatedPassage,
} from './enrolment'
import { mistakeLabel } from './practice'
import { countMistakes } from './salah-history'
import type { Reading } from './enrolment'
import {
  getAssignedPassage,
  getAttemptRange,
  groupAttempts,
} from './practice-passages'
import { PracticeLog, type PracticeSave } from './practice-log'
import { AayahRows, PassageHistory } from './passage-history'
import { CorrectionForm, dueLabel, type EditReading } from './reading-link'
import { TimeInsights } from './time-insights'
import { ReadingStudyQuestions } from './reading-study-questions'
import type { useReadingDrafts } from './reading-drafts'
import { intervalsFor, readingTime, compareReadings } from './reading-insights'
import { surahNames } from '../src/features/mushaf/surah-names'
import {
  bookSection,
  sectionSummary,
  bookRow,
  rowSummary,
  summaryCount,
  disclosure,
  backButton,
} from './recitation-styles'
import { getCalendarDate, getGraduation } from './schedule'

function PracticeResults({
  page,
  read,
}: {
  readonly page: BookPage
  readonly read: Reading
}) {
  const attempts = [...(read.repeats ?? [])].sort(
    (a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
  )
  const groups = groupAttempts(attempts)

  if (!attempts.length) return null

  return (
    <details className="text-sm">
      <summary className={disclosure}>
        {attempts.length} {attempts.length === 1 ? 'recitation' : 'recitations'}
      </summary>

      {[...groups].map(([label, items]) => {
        const first = items[0]

        if (!first) return null

        return (
          <details key={label}>
            <summary className={disclosure}>
              {label} × {items.length}
            </summary>

            <div className="grid gap-2 py-2">
              <strong>
                Reading ·{' '}
                {mistakeLabel(
                  countMistakes(page, read, getAttemptRange(first)),
                )}
              </strong>

              {items.map((item, index) => (
                <div key={item.attempt_id ?? item.recorded_at}>
                  <span>
                    Practice {index + 1} · {formatBookDate(item.recited_date)} ·{' '}
                    {mistakeLabel(item.marks?.length ?? null)}
                  </span>

                  {item.marks && <AayahRows page={page} marks={item.marks} />}
                </div>
              ))}
            </div>
          </details>
        )
      })}
    </details>
  )
}

function ReadingDetails({
  section,
  children,
}: {
  readonly section: string | undefined
  readonly children: React.ReactNode
}) {
  if (!section) return children

  return (
    <BookDetails section={section}>
      <summary className={disclosure}>Details</summary>

      {children}
    </BookDetails>
  )
}

export function ReadingResults({
  drafts,
  pages,
  save,
  edit,
}: {
  readonly pages: readonly BookPage[]
  readonly drafts: ReturnType<typeof useReadingDrafts>
  readonly save: PracticeSave
  readonly edit: EditReading
}) {
  const history = useBookSection('earlier')
  const client = useAccountQueryClient()
  const { today } = useRevisionDay()
  const results = pages
    .flatMap((page) => {
      const final = getGraduation(page, today)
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
  const [initiallyOpen] = useState(() => current.some((item) => item.active))
  const retrying = useRef(false)
  const resultsHeading = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (!retrying.current || !drafts.query.data) return

    retrying.current = false
    if (document.activeElement !== document.body) return

    const action =
      resultsHeading.current?.parentElement?.querySelector<HTMLButtonElement>(
        'details[open] > article > button[aria-haspopup="dialog"]',
      )
    const target = action ?? resultsHeading.current

    target?.focus()
  }, [drafts.query.data])
  const [requested, setRequested] = useState(() =>
    new URLSearchParams(window.location.search).get('question'),
  )
  const destination = drafts.query.data?.find(
    (row) => requested && row.question_id === requested,
  )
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
      current: recent,
    }: (typeof results)[number],
    index: number,
  ) {
    const label = `${describePage(page)}, started ${page.start_date}, scheduled ${read.scheduled_date}`
    const marks = read.marks ?? []
    const readingKey = pageKey(page) + read.scheduled_date
    const compact = latest && marks.length > 0

    return (
      <BookDetails
        section={`result-${pageKey(page)}-${read.scheduled_date}`}
        key={readingKey}
        open={index === 0}
        className={recent ? bookRow : undefined}
      >
        <summary className={recent ? rowSummary : disclosure}>
          <span>
            <strong className="block font-book-slab text-[1.0625rem]">
              {pages.filter((item) => item.page === page.page).length > 1
                ? describePage(page)
                : `Page ${page.page}`}
            </strong>

            <span className="block text-sm font-normal text-book-muted">
              {[formatBookDate(read.completed_date), readingTime(read)]
                .filter(Boolean)
                .join(' · ')}

              {dueLabel(read) && ` · ${dueLabel(read)}`}

              {hasRepeatedPassage(pages, page) &&
                ` · Started ${formatBookDate(page.start_date, 'full')}`}
            </span>
          </span>

          <small className={summaryCount}>{mistakeLabel(read.mistakes)}</small>
        </summary>

        <article aria-label={label} className="grid gap-2 py-3">
          {compact && <ReadingPractice record={page} marks={marks} />}

          <PracticeResults page={page} read={read} />

          {drafts.query.data && (
            <ReadingStudyQuestions
              page={page}
              read={read}
              storage={drafts.forReading(page, read.scheduled_date)}
              requested={requested}
              onReturn={() => {
                setRequested(null)
                const url = new URL(window.location.href)
                url.searchParams.delete('question')
                window.history.replaceState(window.history.state, '', url)
              }}
            />
          )}

          <ReadingDetails
            section={
              compact
                ? `details-${pageKey(page)}-${read.scheduled_date}`
                : undefined
            }
          >
            <div className="grid gap-2">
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
                        item.attempt_id ??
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
                  <BookDetails
                    section={`marks-${pageKey(page)}-${read.scheduled_date}`}
                  >
                    <summary className={disclosure}>
                      <span>Marked words</span> · {marks.length}
                    </summary>

                    <AayahRows page={page} marks={marks} />
                  </BookDetails>
                )
              )}

              <div className="flex flex-wrap justify-between">
                <PassageHistory page={page} selected={read} />

                <CorrectionForm page={page} read={read} edit={edit} />
              </div>

              {latest && (
                <PracticeLog
                  page={page}
                  read={read}
                  save={save}
                  suggest={active}
                />
              )}
            </div>
          </ReadingDetails>
        </article>
      </BookDetails>
    )
  }
  return (
    <section
      aria-label="Reading results"
      className="mb-3 border-0 border-solid border-book-ink has-[>details:not([open])]:border-b"
    >
      <BookDetails
        section="results"
        open={initiallyOpen}
        className={bookSection}
      >
        <summary ref={resultsHeading} className={sectionSummary}>
          <span>Reading results</span>

          <small className={summaryCount}>
            {results.length} {results.length === 1 ? 'reading' : 'readings'}
          </small>
        </summary>

        {drafts.query.isError && (
          <div role="alert">
            Couldn’t load Study questions.
            <button
              type="button"
              className={backButton}
              onClick={() => {
                retrying.current = true
                void drafts.query.refetch()
              }}
            >
              Retry Study questions
            </button>
          </div>
        )}

        {current.map(renderResult)}

        {earlier.length > 0 && (
          <details className={bookRow} {...history}>
            <summary className={rowSummary}>
              <span>Earlier readings</span>

              <small className={summaryCount}>
                {earlier.length} {earlier.length === 1 ? 'reading' : 'readings'}
              </small>
            </summary>

            {(history.open || destination) && earlier.map(renderResult)}
          </details>
        )}

        <TimeInsights pages={pages} edit={edit} />
      </BookDetails>
    </section>
  )
}
