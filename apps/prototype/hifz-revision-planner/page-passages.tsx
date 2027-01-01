import { useAccountQueryClient } from '../src/app/use-account-query-client'
import type { AayahRange, BookPage, PracticeAttempt } from './enrolment'
import { useRevisionDay } from './revision-deadline'
import { PassageExcerpt } from './passage-excerpt'
import {
  getAssignedPassage,
  getAttemptRange,
  groupAttempts,
} from './practice-passages'
import { primaryButton } from './recitation-styles'

export function PagePassages({
  record,
  attempts,
  recent,
  suggested,
  portion,
  choose,
  preview,
  practiceRef,
  practise,
}: {
  readonly record: BookPage
  readonly attempts: readonly PracticeAttempt[]
  readonly recent: AayahRange | undefined
  readonly suggested: AayahRange | undefined
  readonly portion: AayahRange
  readonly choose: (range: AayahRange) => void
  readonly preview: () => void
  readonly practiceRef: React.Ref<HTMLButtonElement> | undefined
  readonly practise: () => void
}) {
  const client = useAccountQueryClient()
  const whole = getAssignedPassage(record)
  const { today } = useRevisionDay()
  const daily = attempts.filter((attempt) => attempt.recited_date === today)
  const groups = groupAttempts(attempts)
  const marked = suggested && getAssignedPassage(suggested)
  const last = recent && getAssignedPassage(recent)
  const custom = ![marked, last, whole].includes(getAssignedPassage(portion))

  function card(title: string, range: AayahRange) {
    const label = getAssignedPassage(range)
    const active = getAssignedPassage(portion) === label
    const count = groups.get(label)?.length

    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => choose(range)}
        className="grid w-full cursor-pointer gap-2 rounded-xl border border-solid border-book-rule bg-transparent p-4 text-start text-book-ink hover:border-book-mark aria-pressed:border-book-mark aria-pressed:bg-book-wash"
      >
        <span className="flex items-center gap-2 text-base font-bold">
          <span
            aria-hidden="true"
            className={
              active
                ? 'size-4 rounded-full border-4 border-solid border-book-mark'
                : 'size-4 rounded-full border border-solid border-book-muted'
            }
          />

          {title}

          {count && <small className="ms-auto text-book-muted">×{count}</small>}
        </span>

        <PassageExcerpt
          record={{ ...record, ...range }}
          client={client}
          stacked
        />
      </button>
    )
  }

  return (
    <div className="grid min-h-0 gap-3 overflow-y-auto bg-book-paper p-4 text-book-ink">
      {attempts.length > 0 && (
        <div className="text-sm text-book-muted">
          {attempts.length}{' '}
          {attempts.length === 1 ? 'recitation' : 'recitations'} ·{' '}
          {daily.length} today
        </div>
      )}

      <h3 className="m-0 font-book-slab text-lg">Choose a passage</h3>

      {custom && card('Custom passage', portion)}

      {recent &&
        ![marked, whole].includes(getAssignedPassage(recent)) &&
        card('Last practised', recent)}

      {suggested &&
        getAssignedPassage(suggested) !== whole &&
        card('Marked passage', suggested)}

      {card('Whole page', record)}

      <button
        type="button"
        className="min-h-11 cursor-pointer border-0 bg-transparent font-bold text-book-mark"
        onClick={preview}
      >
        View on page &amp; adjust range
      </button>

      {attempts.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer font-bold leading-[2.75rem]">
            Practice history
          </summary>

          {[...groups].map(
            ([label, items]) =>
              items[0] && (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 border-0 border-t border-solid border-book-rule py-2"
                >
                  <PassageExcerpt
                    client={client}
                    record={{ ...record, ...getAttemptRange(items[0]) }}
                  />
                  ×{items.length}
                </div>
              ),
          )}
        </details>
      )}

      <button
        type="button"
        ref={practiceRef}
        className={primaryButton}
        onClick={practise}
      >
        Practise selected passage
      </button>
    </div>
  )
}
