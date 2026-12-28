import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { loadPracticePassages, getAssignedPassage } from './practice-passages'
import type { CurrentMark } from './practice'
import { type BookPage, describePage, pageKey, entry } from './enrolment'
import type { CompletionSave } from './recitations'
import { detail, primaryButton, subheading } from './recitation-styles'
import { getPracticeResult, getPracticeDeadline } from './practice'
import { getGraduation, getToday } from './schedule'
import { PassagePreview } from './passage-preview'

function PracticePassages({
  page,
  marks = [],
}: {
  readonly page: BookPage
  readonly marks: readonly CurrentMark[] | undefined
}) {
  const client = useAccountQueryClient()
  const { data, isError } = useQuery(
    {
      enabled: marks.length > 0,
      queryKey: ['practice-layout', pageKey(page), marks],
      queryFn: ({ signal }) => loadPracticePassages(page, marks, signal),
    },
    client,
  )

  if (!marks.length || isError) {
    return (
      <>
        <strong>Practise the whole passage · {getAssignedPassage(page)}</strong>

        {isError && (
          <span>Couldn’t locate all marks. Context unavailable.</span>
        )}

        <PassagePreview range={page} />
      </>
    )
  }

  if (!data) return null

  return data.map((suggestion) => (
    <div className="grid gap-1" key={suggestion.reason}>
      <strong>Practise {getAssignedPassage(suggestion.range)}</strong>

      <span>{suggestion.reason}</span>

      {suggestion.missingPrevious && <span>Previous aayah unavailable.</span>}

      {suggestion.missingNext && <span>Following aayah unavailable.</span>}

      <PassagePreview range={suggestion.range} />
    </div>
  ))
}

export function ReadingResults({
  pages,
  save,
}: {
  readonly pages: readonly BookPage[]
  readonly save: CompletionSave
}) {
  const results = pages.flatMap((page) => {
    const final = getGraduation(page)

    return page.completions.map((read) => ({
      page,
      read,
      graduated: read === final?.read ? final.date : undefined,
    }))
  })

  if (!results.length) return null

  return (
    <section className={detail} aria-label="Reading results">
      <h3 className={subheading}>Reading results</h3>

      {results.map(({ page, read, graduated }) => {
        const { score, reason, due, count, superseded } = getPracticeResult(
          page,
          read,
        )
        const deadline = getPracticeDeadline(page, read)
        const incomplete = getToday() > deadline || superseded
        const failed =
          save.isError &&
          save.variables.scheduled_date === read.scheduled_date &&
          pageKey(save.variables) === pageKey(page)
        const action = failed ? 'Retry repetition' : 'Log repetition'
        const label = `${describePage(page)}, started ${page.start_date}, scheduled ${read.scheduled_date}`

        return (
          <article
            key={pageKey(page) + read.scheduled_date}
            aria-label={label}
            className="grid justify-items-start gap-2 border-0 border-b border-solid border-book-rule py-3"
          >
            <span>
              {describePage(page)} · {read.scheduled_date}
            </span>

            {graduated && <strong>Graduated · {graduated}</strong>}

            <strong>
              Count {read.mistakes} · Score {score}
            </strong>

            <span>
              {reason} · {due ? 'Score reached 3' : 'No extra practice'}
            </span>

            {due && count === 3 && (
              <span role="status">3 of 3 repetitions · Practice complete</span>
            )}

            {due && count < 3 && incomplete && (
              <span>
                {count} of 3 repetitions · {3 - count} incomplete
              </span>
            )}

            {due && count < 3 && !incomplete && (
              <>
                <PracticePassages page={page} marks={read.marks} />

                <span role="status">
                  {count} of 3 repetitions · By {deadline}
                </span>

                {failed && (
                  <p role="alert">
                    Couldn’t confirm this repetition. Retry to check the saved
                    count.
                  </p>
                )}

                <button
                  type="button"
                  disabled={save.isPending}
                  onClick={() =>
                    save.mutate({
                      ...entry.parse(page),
                      ...read,
                      repetitions: count + 1,
                    })
                  }
                  aria-label={`${action} for ${label}`}
                  className={primaryButton}
                >
                  {action}
                </button>
              </>
            )}
          </article>
        )
      })}
    </section>
  )
}
