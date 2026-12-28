import { Icon } from '@scratch-pages/ui'
import {
  formatDate,
  today,
  getSampleRange,
  type RecitationPageNumber,
} from './recitation-fixture'
import { PassagePreview } from './passage-preview'
import { getAssignedPassage } from './practice-passages'
import { getEventTotal, type SavedReview } from './review-marks'

import {
  detail,
  ledgerTable,
  meta,
  paragraph,
  primaryButton,
  subheading,
} from './recitation-styles'

export function MistakeHistory({
  page,
  reviews,
  repetitions,
  onPractice,
  returnTarget,
}: {
  readonly page: number
  readonly reviews: readonly SavedReview[]
  readonly repetitions: number
  readonly returnTarget: React.Ref<HTMLButtonElement>
  readonly onPractice: (trigger: HTMLButtonElement) => void
}) {
  const events = reviews.flatMap(({ date, marks }) =>
    marks.filter(({ events }) => events > 0).map((mark) => ({ ...mark, date })),
  )
  const aayaat = [...new Set(events.map(({ aayah }) => aayah))].sort()

  if (!events.length)
    return <p className={paragraph}>No mistakes recorded for page {page}.</p>

  return (
    <>
      <p className={meta}>Page {page}</p>

      <table className={ledgerTable}>
        <caption className="sr-only">Mistakes by aayah and date</caption>

        <thead>
          <tr>
            <th scope="col">Aayah</th>

            <th scope="col">Recitation</th>

            <th scope="col">Mistakes</th>
          </tr>
        </thead>

        {aayaat.map((aayah) => (
          <tbody key={aayah}>
            {events
              .filter((event) => event.aayah === aayah)
              .map((event) => (
                <tr key={event.date}>
                  <th scope="row">{aayah}</th>

                  <td>{formatDate(event.date)}</td>

                  <td>{event.events}</td>
                </tr>
              ))}
          </tbody>
        ))}
      </table>

      {reviews.some(
        ({ date, marks }) => date === today && getEventTotal(marks) >= 3,
      ) && (
        <section className={detail} aria-label="Practice for this page">
          <h3 className={subheading}>
            {repetitions === 3 ? 'Practice complete' : 'Practice due'}
          </h3>

          <p className={paragraph}>{repetitions} of 3 repetitions complete</p>

          <button
            ref={returnTarget}
            type="button"
            className={primaryButton}
            onClick={(event) => onPractice(event.currentTarget)}
          >
            <Icon name="play" /> Practice page {page}
          </button>
        </section>
      )}
    </>
  )
}

export function Practice({
  page,
  repetitions,
  log,
  recommended,
}: {
  readonly page: RecitationPageNumber
  readonly repetitions: number
  readonly recommended: boolean
  readonly log: () => void
}) {
  const range = getSampleRange(page, recommended)

  return (
    <>
      <p className={meta}>
        Page {page} · Due {formatDate(today)}
      </p>

      <section className={detail} aria-label="Assigned passage practice">
        <h3 className={subheading}>
          {recommended
            ? getAssignedPassage(range)
            : 'Repeat the assigned passage'}
        </h3>

        <PassagePreview range={range} />

        <p className={paragraph}>Finish before the next scheduled read.</p>

        <div className="my-4 flex flex-wrap gap-[0.65rem]" aria-hidden="true">
          {[1, 2, 3].map((number) => (
            <span
              key={number}
              className="grid size-11 place-items-center rounded-full border-2 border-solid border-book-mark font-book-mono text-[1.1rem]/none font-bold text-book-mark"
            >
              {number <= repetitions ? '✓' : number}
            </span>
          ))}
        </div>

        <p className={paragraph} role="status">
          {repetitions} of 3 complete
        </p>

        <button
          type="button"
          className={primaryButton}
          aria-disabled={repetitions === 3}
          onClick={log}
        >
          <Icon name="add" /> Log repetition
        </button>
      </section>
    </>
  )
}
