import { Button } from '@scratch-pages/ui'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { Rating } from './recall/session-storage'
import { useReadingEdition } from '../src/app/reading-settings'
import type { Sequence } from '../src/features/study/qaf-comparison'
import { verifySequence } from './verify-sequence'
import type { StudyPassage } from '../src/features/study/study-passages'

type SequenceStudyProps = {
  readonly entry: Sequence
  readonly onRate?: (rating: Rating) => void
  readonly children?: ReactNode
  readonly renderLocation?: ((passage: StudyPassage) => ReactNode) | undefined
}

export function SequenceStudy(props: SequenceStudyProps) {
  const edition = useReadingEdition()
  const [attempt, setAttempt] = useState(0)

  return (
    <SequenceAttempt
      key={JSON.stringify([edition, props.entry.data, attempt])}
      {...props}
      onRetry={() => setAttempt(attempt + 1)}
    />
  )
}

function SequenceAttempt({
  entry,
  onRate,
  children,
  renderLocation,
  onRetry,
}: SequenceStudyProps & { readonly onRetry: () => void }) {
  const edition = useReadingEdition()
  const [verified, setVerified] = useState<Awaited<
    ReturnType<typeof verifySequence>
  > | null>()
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    void verifySequence(entry, edition, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setVerified(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setVerified(null)
      })

    return () => controller.abort()
  }, [entry, edition])

  if (verified === undefined) return <p role="status">Checking the sequence…</p>
  if (!verified)
    return (
      <div role="alert">
        Could not check the sequence.{' '}
        <Button onClick={onRetry}>Retry verification</Button>
      </div>
    )

  const { steps } = verified
  const step = steps[index]
  const complete = revealed && index === steps.length - 1

  return (
    <>
      <SequenceControls
        steps={steps}
        index={index}
        revealed={revealed}
        onChange={(position, show) => {
          setIndex(position)
          setRevealed(show)
        }}
      />

      {renderLocation && step && (
        <div className="flex flex-wrap gap-2">
          {renderLocation(step.ending.passage)}

          {revealed && renderLocation(step.opening.passage)}
        </div>
      )}

      {complete && children}

      {onRate && complete && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onRate('recalled')}>Recalled</Button>

          <Button variant="outline" onClick={() => onRate('again')}>
            Review tomorrow
          </Button>
        </div>
      )}
    </>
  )
}

export function SequenceControls({
  steps,
  index,
  revealed,
  blocked,
  cueBlocked,
  onChange,
}: {
  readonly steps: Awaited<ReturnType<typeof verifySequence>>['steps']
  readonly index: number
  readonly revealed: boolean
  readonly blocked?: boolean
  readonly cueBlocked?: boolean
  readonly onChange: (position: number, show: boolean) => void
}) {
  const step = steps[index]
  const toggle = useRef<HTMLButtonElement>(null)

  function move(position: number) {
    onChange(position, false)
    toggle.current?.focus()
  }

  if (!step) return null

  return (
    <div className="grid gap-2">
      <div aria-live="polite" className="grid gap-1">
        <p className="m-0 text-sm">
          Step {index + 1} of {steps.length} · {step.from} → {step.to}
        </p>

        {cueBlocked ? (
          <p className="m-0">This ending would reveal another question.</p>
        ) : (
          <p lang="ar" dir="rtl" className="m-0 text-xl leading-loose">
            {step.ending.text}
          </p>
        )}

        {revealed && !blocked && step.ending.page !== step.opening.page && (
          <bdi dir="ltr" className="text-sm">
            {step.to} · Page {step.opening.page}
          </bdi>
        )}

        {revealed && !blocked && (
          <p
            lang="ar"
            dir="rtl"
            className="m-0 text-xl leading-loose text-ui-primary"
          >
            {step.opening.text}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2" dir="rtl">
        {index > 0 && (
          <Button variant="outline" onClick={() => move(index - 1)}>
            Previous step
          </Button>
        )}

        <Button ref={toggle} onClick={() => onChange(index, !revealed)}>
          {revealed ? 'Try again' : 'Reveal opening'}
        </Button>

        {revealed && index + 1 < steps.length && (
          <Button onClick={() => move(index + 1)}>Next step</Button>
        )}
      </div>
    </div>
  )
}
