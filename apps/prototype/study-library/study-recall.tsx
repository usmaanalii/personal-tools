import { StudyButton } from './study-button'
import { useState } from 'react'
import { mistakeDates, recallSequence } from './study-fixtures'

export function RecallSequence({ showStep }: { readonly showStep: boolean }) {
  return (
    <ol className="study-sequence" aria-label="Recall sequence" dir="rtl">
      {recallSequence.map((term, index) => (
        <li key={term}>
          {index === 1 && !showStep ? (
            <bdi>Missing step</bdi>
          ) : (
            <bdi lang="ar">{term}</bdi>
          )}
        </li>
      ))}
    </ol>
  )
}

export function RecallMistakes() {
  return (
    <div className="study-mistakes">
      <h3>Repeated mistake</h3>
      <p>Skipped the opening word. Recorded on two separate dates.</p>
      <ul>
        {mistakeDates.map((date) => (
          <li key={date}>
            <time dateTime={date}>{date}</time>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function StudyRecall({
  onOpenPassage,
}: {
  readonly onOpenPassage: () => void
}) {
  const [revealed, setRevealed] = useState(false)

  return (
    <>
      <p>Maryam 65–66 · What is the first word of the next aayah?</p>
      <RecallSequence showStep={revealed} />
      <div className="study-actions">
        <StudyButton
          aria-expanded={revealed}
          onClick={() => setRevealed(!revealed)}
        >
          {revealed ? 'Hide step' : 'Reveal step'}
        </StudyButton>
        <StudyButton variant="outline" onClick={onOpenPassage}>
          Open Maryam 65–66
        </StudyButton>
      </div>
      <RecallMistakes />
    </>
  )
}
