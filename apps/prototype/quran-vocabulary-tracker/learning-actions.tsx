import { SaveButton } from './save-button'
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
  readonly pending: LearningAction | undefined
}) {
  if (pending) return 'Saving…'
  if (canUndo) return 'Removed from known words'
  if (action === 'remove') return 'Word marked as known'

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
  readonly pending: LearningAction | undefined
  readonly retryAction?: LearningAction | undefined
  readonly onAction: (action: LearningAction) => void
}) {
  const known = action === 'remove' && !retryAction
  const label = known ? 'Known' : labels[action]

  return (
    <div className="grid flex-1 basis-32 gap-2">
      <p role="status" className="sr-only">
        {getLearningStatus({ action, canUndo, pending })}
      </p>

      {retryAction && <ReaderAlert>Could not save this change.</ReaderAlert>}

      <SaveButton
        busy={pending === action}
        aria-label={known ? labels.remove : undefined}
        title={known ? labels.remove : undefined}
        icon={retryAction === action ? 'retry' : 'check'}
        size="compact"
        variant="outline"
        aria-disabled={!!pending}
        onClick={() => onAction(action)}
      >
        {retryAction === action ? 'Try again' : label}
      </SaveButton>

      {canUndo && action === 'learn' && (
        <SaveButton
          busy={pending === 'undo'}
          icon={retryAction === 'undo' ? 'retry' : 'undo'}
          size="compact"
          variant="ghost"
          aria-disabled={!!pending}
          onClick={() => onAction('undo')}
        >
          {retryAction === 'undo' ? 'Try again' : labels.undo}
        </SaveButton>
      )}
    </div>
  )
}
