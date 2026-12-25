import { formatDate, today } from './recitation-fixture'
import { getEventTotal, type SavedReview } from './review-marks'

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

  if (!events.length) return <p>No mistakes recorded for page {page}.</p>

  return (
    <>
      <p className="recitation-meta">Page {page}</p>
      <table className="recitation-grid">
        <caption className="recitation-sr-only">
          Mistakes by aayah and date
        </caption>
        <thead>
          <tr>
            <th scope="col">Aayah</th>
            <th scope="col">Recitation</th>
            <th scope="col">Events</th>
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
        <section
          className="recitation-detail"
          aria-label="Practice for this page"
        >
          <h3>{repetitions === 3 ? 'Practice complete' : 'Practice due'}</h3>
          <p>{repetitions} of 3 repetitions complete</p>
          <button
            ref={returnTarget}
            type="button"
            className="recitation-primary"
            onClick={(event) => onPractice(event.currentTarget)}
          >
            Practice page {page}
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
  passage,
}: {
  readonly page: number
  readonly repetitions: number
  readonly passage?: string
  readonly log: () => void
}) {
  return (
    <>
      <p className="recitation-meta">
        Page {page} · Due {formatDate(today)}
      </p>
      <section
        className="recitation-detail"
        aria-label="Assigned passage practice"
      >
        <h3>{passage ?? 'Repeat the assigned passage'}</h3>
        <p>Finish before the next scheduled read.</p>
        <div className="recitation-repetitions" aria-hidden="true">
          {[1, 2, 3].map((number) => (
            <span key={number}>{number <= repetitions ? '✓' : number}</span>
          ))}
        </div>
        <p role="status">{repetitions} of 3 complete</p>
        <button
          type="button"
          className="recitation-primary"
          aria-disabled={repetitions === 3}
          onClick={log}
        >
          Log repetition
        </button>
      </section>
    </>
  )
}
