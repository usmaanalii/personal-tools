import { Button } from '@scratch-pages/ui'
import { type RefObject, useEffect, useRef, useState } from 'react'
import {
  type createStudyQuestionClient,
  type StudyQuestion,
  StudySessionExpiredError,
} from '@prototype/src/features/study/study-question-client'

export function useQuestionRemoval({
  client,
  lifetime,
  onRemoved,
  reload,
  focusNotes,
  onExpired,
}: {
  readonly client: Pick<
    ReturnType<typeof createStudyQuestionClient>,
    'save' | 'remove'
  >
  readonly lifetime: RefObject<AbortController | null>
  readonly onRemoved: (id: StudyQuestion['id']) => void
  readonly reload: () => Promise<void>
  readonly focusNotes: () => void
  readonly onExpired: () => void
}) {
  const [removed, setRemoved] = useState<StudyQuestion>()
  const [removal, setRemoval] = useState<{
    readonly id: StudyQuestion['id']
    readonly status: 'removing' | 'failed'
  }>()
  const [undoStatus, setUndoStatus] = useState<'idle' | 'restoring' | 'failed'>(
    'idle',
  )
  const changingQuestions =
    removal?.status === 'removing' || undoStatus === 'restoring'
  const undoButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (removed && document.activeElement === document.body)
      undoButton.current?.focus()
  }, [removed])

  async function removeQuestion(question: StudyQuestion) {
    const signal = lifetime.current?.signal

    if (!signal) return

    setRemoval({ id: question.id, status: 'removing' })

    try {
      const deleted = await client.remove(question.id, signal)

      if (signal.aborted) return

      onRemoved(question.id)
      setRemoved(deleted)
      setRemoval(undefined)
      setUndoStatus('idle')

      if (!deleted) focusNotes()
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) {
        onExpired()
        return
      }

      setRemoval({ id: question.id, status: 'failed' })
    }
  }

  async function undoRemoval() {
    const signal = lifetime.current?.signal

    if (!removed || !signal) return

    setUndoStatus('restoring')

    try {
      await client.save(removed, signal)

      if (signal.aborted) return

      await reload()

      if (signal.aborted) return

      setRemoved(undefined)
      setUndoStatus('idle')
      focusNotes()
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) {
        onExpired()
        return
      }

      setUndoStatus('failed')
    }
  }

  return {
    changingQuestions,
    removal,
    removeQuestion,
    canUndo: Boolean(removed),
    undoButton,
    undoRemoval,
    undoStatus,
  }
}

type QuestionRemoval = ReturnType<typeof useQuestionRemoval>

export function UndoRemoval({
  actions,
}: {
  readonly actions: QuestionRemoval
}) {
  const { canUndo, changingQuestions, undoButton, undoRemoval, undoStatus } =
    actions

  if (!canUndo) return null

  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="status">Question removed.</p>

      <Button
        icon="undo"
        size="compact"
        variant="ghost"
        ref={undoButton}
        disabled={changingQuestions}
        onClick={() => void undoRemoval()}
      >
        {undoStatus === 'restoring' ? 'Restoring…' : 'Undo removal'}
      </Button>

      {undoStatus === 'failed' && (
        <p role="alert">Could not restore question. Try again.</p>
      )}
    </div>
  )
}

export function RemoveQuestion({
  actions,
  detail,
}: {
  readonly actions: QuestionRemoval
  readonly detail: StudyQuestion
}) {
  const { changingQuestions, removal, removeQuestion } = actions
  const removalStatus = removal?.id === detail.id ? removal.status : 'idle'
  const removalLabel = {
    removing: 'Removing…',
    failed: 'Retry removal',
    idle: 'Remove question',
  }[removalStatus]

  return (
    <>
      <Button
        icon={removalStatus === 'failed' ? 'retry' : undefined}
        variant="ghost"
        size="compact"
        disabled={changingQuestions}
        onClick={() => void removeQuestion(detail)}
      >
        {removalLabel}
      </Button>

      {removalStatus === 'failed' && (
        <p role="alert">Could not remove question. Try again.</p>
      )}
    </>
  )
}
