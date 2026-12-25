import { StudyButton } from './study-button'
import { useState } from 'react'
import { mistakeDates, recallSequence } from './study-fixtures'

export function RecallSequence({ showStep }: { readonly showStep: boolean }) {
  return (
    <ol
      className="flex flex-wrap justify-start gap-7 ps-6 [&_li]:rounded-study [&_li]:border [&_li]:border-solid [&_li]:border-study-rule [&_li]:bg-study-paper [&_li]:px-2 [&_li]:py-1 [&_[lang=ar]]:font-study-arabic [&_[lang=ar]]:leading-[1.6] [&_bdi]:text-[1.2em]"
      aria-label="Recall sequence"
      dir="rtl"
    >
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
    <div className="grid gap-2 border-t border-study-rule py-3">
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
      <div className="flex flex-wrap items-center gap-2">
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
