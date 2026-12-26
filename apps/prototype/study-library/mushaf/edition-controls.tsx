import { Button } from '@scratch-pages/ui'
import {
  choiceEditions,
  MushafSourceSelect,
} from '../../src/features/mushaf/mushaf-source-select'
import { editionLabels } from '../../src/features/mushaf/mushaf-source'
import type { useStudyMushaf } from './use-study-mushaf'

export function EditionControls({
  controls,
}: {
  readonly controls: ReturnType<typeof useStudyMushaf>['controls']
}) {
  const {
    sourceSelect,
    changeEdition,
    editionStatus,
    alternate,
    shownChoice,
    originalChoice,
    requestedChoice,
  } = controls
  const otherEdition = editionLabels[choiceEditions[requestedChoice]]

  return (
    <>
      <MushafSourceSelect
        studyEditions
        selectRef={sourceSelect}
        value={editionStatus === 'loading' ? requestedChoice : shownChoice}
        onChange={(choice) => void changeEdition(choice)}
      />

      {alternate && !alternate.original && (
        <Button
          icon="back"
          size="compact"
          variant="ghost"
          onClick={() => {
            void changeEdition(originalChoice)
            sourceSelect.current?.focus()
          }}
        >
          Return to original study page
        </Button>
      )}

      {editionStatus === 'loading' && (
        <p role="status">Finding this passage in {otherEdition}…</p>
      )}

      {editionStatus === 'failed' && (
        <div>
          <p role="alert">Could not verify this passage in {otherEdition}.</p>

          <Button
            icon="retry"
            size="compact"
            variant="ghost"
            onClick={() => void changeEdition(requestedChoice)}
          >
            Retry edition switch
          </Button>
        </div>
      )}

      {alternate?.wordMismatch && (
        <p role="status">
          Showing aayah <bdi>{alternate.aayah}</bdi>. The exact word could not
          be verified in this edition.
        </p>
      )}
    </>
  )
}
