import { Button, Icon } from '@scratch-pages/ui'
import { useState, type ReactNode } from 'react'
import { focusTitle } from './focus-title'
import { SaveButton } from '../save-button'
import type { Word } from './practice-words'
import type { Attempt } from './use-review-round'

type Scores = readonly Pick<Attempt<unknown>, 'rating' | 'hinted'>[]

type Result = Scores[number] & {
  readonly ref: string
  readonly render: (featured: boolean) => ReactNode
}

const ratings: readonly Result['rating'][] = [
  'remembered',
  'recognised',
  'missed',
  'skipped',
]

const outcomes = {
  missed: 'Missed',
  remembered: 'Remembered',
  recognised: 'Recognised',
  skipped: 'Skipped',
}

export function ResultWord({
  word,
  featured,
}: {
  readonly word: Word
  readonly featured: boolean
}) {
  return (
    <div
      className={
        featured
          ? 'grid min-w-0 gap-3 text-center [@media(max-height:40rem)]:gap-1'
          : 'flex min-w-0 flex-1 flex-wrap-reverse items-center justify-between gap-x-3'
      }
    >
      <bdi
        lang="ar"
        dir="rtl"
        className={
          featured
            ? 'max-w-full font-serif text-5xl leading-loose wrap-anywhere [@media(max-height:40rem)]:font-[family-name:Amiri,serif] [@media(max-height:40rem)]:text-[2.5rem]'
            : 'order-last max-w-full font-serif text-3xl leading-loose wrap-anywhere [@media(max-height:40rem)]:text-2xl'
        }
      >
        {word.text}
      </bdi>

      <span
        className={
          featured
            ? 'text-xl font-semibold wrap-anywhere'
            : 'flex-1 font-semibold wrap-anywhere'
        }
      >
        {word.meaning}
      </span>
    </div>
  )
}

function WordList({
  words,
  label,
}: {
  readonly words: readonly Result[]
  readonly label: string
}) {
  return (
    <ul
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users scroll long word lists independently of the dialog.
      tabIndex={0}
      className="m-0 max-h-64 list-none overflow-y-auto border-b border-ui-border p-0"
    >
      {words.map((item) => (
        <li
          key={item.ref}
          className="border-t border-ui-border py-2 [@media(max-height:40rem)]:py-1"
        >
          {item.render(false)}

          <span className="flex items-center gap-2 text-sm font-semibold text-ui-muted">
            {item.rating === 'missed' && <Icon name="retry" />}

            {outcomes[item.rating]}
          </span>
        </li>
      ))}
    </ul>
  )
}

function OtherWords({
  words,
  label,
}: {
  readonly words: readonly Result[]
  readonly label: string
}) {
  const [open, setOpen] = useState(false)
  const only = words.length === 1 && words[0]

  if (!words.length) return null

  return (
    <details
      className="group"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-1 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        {only && only.rating !== 'skipped' && (
          <span className="text-emerald-800 dark:text-emerald-300">
            <Icon name="check" />
          </span>
        )}

        {only ? `${outcomes[only.rating]} word` : `${label} (${words.length})`}

        <span className="ms-auto rotate-90 group-open:-rotate-90">
          <Icon name="next" />
        </span>
      </summary>

      {open && <WordList label={label} words={words} />}
    </details>
  )
}

function getResultTitle(attempts: Scores, retry: boolean) {
  if (
    attempts.some(({ rating }) => rating === 'missed' || rating === 'skipped')
  )
    return 'Round complete'

  return retry ? 'All correct on retry' : 'All correct'
}

export function ReviewResults({
  first,
  attempts,
  retry,
  finish,
  backLabel,
  pending = false,
  failed,
}: {
  readonly pending?: boolean
  readonly failed?: boolean
  readonly first: Scores | null | undefined
  readonly attempts: readonly Result[]
  readonly retry: (() => void) | undefined
  readonly finish: () => void
  readonly backLabel: string
}) {
  const missed = attempts.filter((item) => item.rating === 'missed')
  const others = attempts.filter((item) => item.rating !== 'missed')
  const single = missed.length === 1 && missed[0]

  return (
    <section className="my-auto grid min-w-0 shrink-0 grid-cols-1 gap-5 py-3 [@media(max-height:40rem)]:gap-2 [@media(max-height:40rem)]:py-0">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-900">
          <Icon name="check" />
        </span>

        <div className="grid gap-1">
          <h2 className="m-0 text-2xl font-bold" tabIndex={-1} ref={focusTitle}>
            {getResultTitle(attempts, !!first)}
          </h2>

          <Summary first={first} attempts={attempts} />
        </div>
      </div>

      {single && (
        <section
          aria-label="Try this word again"
          className="relative grid grid-cols-1 gap-5 overflow-hidden rounded-xl bg-ui-primary/7 px-4 py-5 text-center [@media(max-height:40rem)]:gap-9 [@media(max-height:40rem)]:py-3"
        >
          {['-top-10 -left-10', '-bottom-10 -right-10'].map((corner) => (
            <svg
              key={corner}
              aria-hidden="true"
              viewBox="-50 -50 100 100"
              fill="none"
              stroke="currentColor"
              className={`pointer-events-none absolute size-22 text-ui-primary/30 ${corner}`}
            >
              <circle r="7" />

              {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                <path
                  key={angle}
                  transform={`rotate(${angle})`}
                  d="M0 8 11 29 0 48 -11 29Z M0 13 8 29 0 43 -8 29Z"
                />
              ))}
            </svg>
          ))}

          <h3 className="m-0 mx-7 text-sm font-semibold text-ui-primary">
            Try this word again
          </h3>

          {single.render(true)}
        </section>
      )}

      {missed.length > 1 && <WordList words={missed} label="Missed words" />}

      <OtherWords
        words={others}
        label={missed.length ? 'Other words' : 'Reviewed words'}
      />

      <div className="grid gap-2">
        {retry && (
          <SaveButton
            icon="retry"
            busy={pending}
            disabled={pending}
            onClick={retry}
          >
            Retry {missed.length} {single ? 'word' : 'words'}
          </SaveButton>
        )}

        {failed && (
          <p role="alert">
            Could not start your retry. Check your connection and try again.
          </p>
        )}

        <Button
          icon="read"
          variant={retry ? 'ghost' : 'primary'}
          onClick={finish}
        >
          {backLabel}
        </Button>
      </div>
    </section>
  )
}

function Counts({ attempts }: { readonly attempts: Scores }) {
  const hints = attempts.filter((item) => item.hinted).length

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm tabular-nums text-ui-muted">
      {ratings.map((rating) => {
        const count = attempts.filter((item) => item.rating === rating).length

        if (!count) return null

        return (
          <span key={rating}>
            {count} {rating}
          </span>
        )
      })}

      {hints > 0 && <span>Hints used: {hints}</span>}
    </div>
  )
}

function Summary({
  attempts,
  first,
}: {
  readonly attempts: Scores
  readonly first: Scores | null | undefined
}) {
  if (!first) return <Counts attempts={attempts} />

  return (
    <div className="grid gap-3 text-start">
      <section aria-label="Latest retry">
        <h3 className="m-0 text-base">Latest retry</h3>

        <Counts attempts={attempts} />
      </section>

      <section aria-label="First attempt">
        <h3 className="m-0 text-base">First attempt</h3>

        <Counts attempts={first} />
      </section>
    </div>
  )
}
