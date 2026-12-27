import { Button } from '@scratch-pages/ui'
import { ReaderAlert } from './reader-alert'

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
  retryAction,
  onAction,
}: {
  readonly action: LearningAction
  readonly canUndo: boolean
  readonly pending: boolean
  readonly retryAction?: LearningAction | undefined
  readonly onAction: (action: LearningAction) => void
}) {
  return (
    <>
      <p role="status">{getLearningStatus({ action, canUndo, pending })}</p>

      {retryAction && <ReaderAlert>Could not save this change.</ReaderAlert>}

      <div className="flex flex-wrap justify-center gap-2">
        <Button
          icon={retryAction === action ? 'retry' : undefined}
          size="compact"
          variant="ghost"
          aria-disabled={pending}
          onClick={() => onAction(action)}
        >
          {retryAction === action ? 'Try again' : labels[action]}
        </Button>

        {canUndo && action === 'learn' && (
          <Button
            icon={retryAction === 'undo' ? 'retry' : 'undo'}
            size="compact"
            variant="ghost"
            aria-disabled={pending}
            onClick={() => onAction('undo')}
          >
            {retryAction === 'undo' ? 'Try again' : labels.undo}
          </Button>
        )}
      </div>
    </>
  )
}
