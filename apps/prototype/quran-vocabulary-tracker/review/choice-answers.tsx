import { useId } from 'react'
import { Button, Icon } from '@scratch-pages/ui'
import { SaveButton } from '../save-button'
import { focusTitle } from './focus-title'

export function ChoiceAnswers({
  busy,
  locked,
  answer,
  choices,
  selected,
  onSelect,
  onContinue,
  continueLabel,
}: {
  readonly busy: boolean
  readonly locked: boolean
  readonly answer: string
  readonly choices: readonly string[]
  readonly selected: string | null | undefined
  readonly onSelect: (choice: string | null) => void
  readonly onContinue: (correct: boolean) => void
  readonly continueLabel: string
}) {
  const feedbackId = useId()

  if (selected === undefined)
    return (
      <div className="grid gap-2 [@media(max-height:40rem)]:[&>button]:py-2">
        {choices.map((choice, index) => (
          <Button
            key={choice}
            disabled={locked}
            variant="outline"
            onClick={() => onSelect(choice)}
          >
            <span
              aria-hidden="true"
              className="rounded-ui-control bg-ui-background px-2 py-1 text-sm text-ui-muted [@media(max-height:40rem)]:py-0"
            >
              {'ABC'[index]}
            </span>

            <span className="flex-1 text-start">{choice}</span>
          </Button>
        ))}

        <Button
          disabled={locked}
          variant="ghost"
          onClick={() => onSelect(null)}
        >
          I don’t know
        </Button>
      </div>
    )

  const correct = selected === answer

  return (
    <>
      <dl id={feedbackId} className="m-0 grid gap-2">
        {selected && !correct && (
          <div className="flex items-center gap-2 rounded-ui-control border border-solid border-ui-error p-3 text-ui-error">
            <dt className="order-last text-sm">Your answer</dt>

            <dd className="m-0 flex flex-1 items-center gap-2 font-bold">
              <Icon name="close" />

              {selected}
            </dd>
          </div>
        )}

        <div className="flex items-center gap-2 rounded-ui-control border border-solid border-emerald-800 bg-emerald-50 p-3 text-emerald-950">
          <dt className="order-last text-sm">Correct answer</dt>

          <dd className="m-0 flex flex-1 items-center gap-2 font-bold">
            <Icon name="check" />

            {answer}
          </dd>
        </div>
      </dl>

      <h2
        tabIndex={-1}
        ref={focusTitle}
        aria-describedby={feedbackId}
        className="m-0 text-center text-xl"
      >
        {correct ? 'You recognised it' : 'Review again'}
      </h2>

      <SaveButton
        busy={busy}
        disabled={locked}
        onClick={() => onContinue(correct)}
      >
        {continueLabel}
      </SaveButton>
    </>
  )
}
