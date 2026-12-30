import { Button } from '@scratch-pages/ui'
import type { Round } from './client'
import { getMeaningChoices } from './meaning-choices'

export type ReviewMode = Round['mode']

const modes: readonly ReviewMode[] = ['guided', 'mushaf', 'choice']

export const modeLabels = {
  guided: 'Guided recall',
  mushaf: 'In the Mushaf',
  choice: 'Multiple choice',
} satisfies Record<ReviewMode, string>

export function getReviewSelection<T>(
  mode: ReviewMode,
  selected: readonly T[],
  meaning: (word: T) => string | undefined,
) {
  const words =
    mode === 'choice'
      ? selected.filter((word) => getMeaningChoices(meaning(word)?.trim()))
      : selected
  const count = words.length

  if (count === selected.length)
    return { words, label: 'Start review', notice: undefined }

  if (!count)
    return {
      words,
      label: 'Start review',
      notice:
        'No selected words have choices. Switch to Guided recall to review them.',
    }

  return {
    words,
    label: `Start with ${count} ${count === 1 ? 'word' : 'words'}`,
    notice: `Choices available for ${count} of ${selected.length} words. Switch to Guided recall to review all ${selected.length}.`,
  }
}

export function ReviewMode({
  mode,
  setMode,
  notice,
}: {
  readonly mode: ReviewMode
  readonly setMode: (value: ReviewMode) => void
  readonly notice: string | undefined
}) {
  return (
    <>
      <fieldset
        aria-label="Review mode"
        className="m-0 grid min-w-0 grid-cols-3 gap-1 rounded-ui-control border-0 bg-ui-surface p-1"
      >
        {modes.map((value) => (
          <Button
            key={value}
            variant="ghost"
            size="compact"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
          >
            {modeLabels[value]}
          </Button>
        ))}
      </fieldset>

      {notice && (
        <p role="status" className="m-0 text-sm">
          {notice}
        </p>
      )}
    </>
  )
}
