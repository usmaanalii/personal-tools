import { Button, DialogClose, DialogTitle, Icon } from '@scratch-pages/ui'
import { useState, type ReactNode } from 'react'
import { focusHeading } from '../focus-heading'
import {
  reviewDateFormatter,
  type ReviewSchedule,
} from '../study-review-schedule'

type SavedRating = {
  readonly rating: ReviewSchedule['rating']
  readonly dueOn: ReviewSchedule['dueOn'] | undefined
}

export type SaveRating = (
  session: string,
  rating: ReviewSchedule['rating'],
) => SavedRating

export const recallPassageClass =
  '[&_[data-active-mask=true]]:bg-orange-200/60! [&_[data-highlighted=true]]:bg-orange-200/60! [&_[data-highlighted=true]]:text-ui-foreground! [&_[data-highlighted=true]]:inset-shadow-[0_-2px_var(--theme-primary)]'

function focusAction(element: HTMLElement | null) {
  element?.focus()
}

export function DirectRecall({
  prompt,
  position,
  total,
  page,
  answer,
  revealed,
  onReveal,
  onRetry,
  onRate,
  onNext,
  navigation,
  switcher,
  children,
}: {
  readonly prompt: string
  readonly position: number
  readonly total: number
  readonly page: number
  readonly answer: string | undefined
  readonly revealed: boolean
  readonly onReveal: () => void
  readonly onRetry?: (() => void) | undefined
  readonly onRate: SaveRating
  readonly onNext?: (() => void) | undefined
  readonly navigation: ReactNode
  readonly switcher?: ReactNode
  readonly children?: ReactNode
}) {
  const [session] = useState(() => crypto.randomUUID())
  const [result, setResult] = useState<SavedRating>()
  const [retry, setRetry] = useState<ReviewSchedule['rating']>()

  function saveRating(rating: ReviewSchedule['rating']) {
    try {
      setResult(onRate(session, rating))
    } catch {
      setRetry(rating)
    }
  }

  if (result && answer)
    return (
      <ReviewResult
        schedule={result}
        page={page}
        prompt={prompt}
        answer={answer}
        onNext={onNext}
      />
    )

  return (
    <div className="grid max-h-[55dvh] min-w-0 content-start gap-2 overflow-y-auto border-t border-ui-border p-3 wrap-anywhere lg:max-h-none lg:border-s lg:border-t-0 lg:p-5">
      {navigation}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {switcher}

        <span className="text-sm text-ui-muted tabular-nums" aria-live="polite">
          {position} of {total}
        </span>
      </div>

      <DialogTitle
        dir="auto"
        aria-live="polite"
        className="m-0 font-ui-heading text-xl font-semibold"
      >
        {prompt}
      </DialogTitle>

      {revealed && !answer && (
        <p role="status" tabIndex={-1} ref={focusAction}>
          This answer would reveal another question. Shared words stay covered.
        </p>
      )}

      {revealed && answer && (
        <p
          dir="auto"
          aria-live="polite"
          className="m-0 text-xl leading-relaxed"
        >
          {answer}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {!retry && (!revealed || answer) && (
          <Button
            ref={focusAction}
            variant={revealed ? 'soft' : 'primary'}
            className={revealed ? 'flex-1' : ''}
            icon={revealed ? 'reset' : undefined}
            onClick={() => {
              if (!revealed) return onReveal()
              if (onRetry) return onRetry()

              saveRating('again')
            }}
          >
            {revealed ? 'Try again' : 'Reveal answer'}
          </Button>
        )}

        {!retry && revealed && answer && (
          <Button
            variant="soft"
            className="flex-1"
            icon="check"
            onClick={() => saveRating('recalled')}
          >
            Recalled
          </Button>
        )}
      </div>

      {retry && (
        <>
          <p className="m-0" role="alert">
            Could not save your rating. Retry to finish this review.
          </p>

          <Button ref={focusAction} onClick={() => saveRating(retry)}>
            Retry save
          </Button>
        </>
      )}

      {!retry && children}
    </div>
  )
}

function ReviewResult({
  onNext,
  schedule,
  page,
  prompt,
  answer,
}: {
  readonly schedule: SavedRating
  readonly onNext: (() => void) | undefined
  readonly page: number
  readonly prompt: string
  readonly answer: string
}) {
  return (
    <div className="grid max-h-[60dvh] content-start gap-3 overflow-auto border-t border-ui-border p-4 wrap-anywhere lg:max-h-none lg:border-s lg:border-t-0">
      <DialogTitle
        className="m-0 font-ui-heading text-xl text-ui-primary"
        tabIndex={-1}
        ref={focusHeading}
      >
        Review complete
      </DialogTitle>

      <p className="m-0 font-semibold" dir="auto">
        {prompt}
      </p>

      <p
        className="m-0 text-xl underline decoration-ui-primary underline-offset-8"
        dir="auto"
      >
        {answer}
      </p>

      <div className="grid gap-2 border-y border-ui-border py-3">
        <span className="flex items-center gap-2 font-semibold">
          <Icon name={schedule.rating === 'again' ? 'reset' : 'check'} />

          {schedule.rating === 'again' ? 'Try again' : 'Recalled'}
        </span>

        {schedule.dueOn ? (
          <div className="flex flex-wrap justify-between gap-2">
            Next review
            <time
              dateTime={schedule.dueOn}
              className="font-semibold text-ui-primary"
            >
              {reviewDateFormatter.format(new Date(schedule.dueOn))}
            </time>
          </div>
        ) : (
          <span>Next review date unavailable.</span>
        )}
      </div>

      <p className="m-0 text-sm text-ui-muted">
        Review dates are saved in this browser.
      </p>

      <div className="flex flex-wrap gap-2">
        {onNext && <Button onClick={onNext}>Next question</Button>}

        <DialogClose asChild>
          <Button variant={onNext ? 'ghost' : 'primary'}>
            Return to page {page}
          </Button>
        </DialogClose>
      </div>
    </div>
  )
}
