import { Button } from '@scratch-pages/ui'

const labels = {
  learn: 'Mark as known',
  remove: 'Remove from known words',
  undo: 'Undo removal',
}

export type LearningAction = keyof typeof labels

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
      <p role="status">
        {pending
          ? 'Saving…'
          : canUndo
            ? 'Removed from known words'
            : action === 'remove'
              ? 'Known'
              : ''}
      </p>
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
