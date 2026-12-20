import { Button } from '@scratch-pages/ui'

const labels = {
  learn: 'Mark as known',
  remove: 'Remove from known words',
  undo: 'Undo removal',
}

export type LearningAction = keyof typeof labels

function getLearningStatus({
  action,
  canUndo,
  pending,
}: {
  readonly action: LearningAction
  readonly canUndo: boolean
  readonly pending: boolean
}) {
  if (pending) return 'Saving…'
  if (canUndo) return 'Removed from known words'
  if (action === 'remove') return 'Known'

  return ''
}

export function LearningActions({
  action,
  canUndo,
  pending,
  failed,
  onAction,
}: {
  readonly action: LearningAction
  readonly canUndo: boolean
  readonly pending: boolean
  readonly failed: boolean
  readonly onAction: (action: LearningAction) => void
}) {
  return (
    <>
      <p role="status">{getLearningStatus({ action, canUndo, pending })}</p>
      {failed && <p role="alert">Could not save this change. Try again.</p>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button aria-disabled={pending} onClick={() => onAction(action)}>
          {labels[action]}
        </Button>
        {canUndo && action === 'learn' && (
          <Button
            variant="outline"
            aria-disabled={pending}
            onClick={() => onAction('undo')}
          >
            Undo removal
          </Button>
        )}
      </div>
    </>
  )
}
