import { Button, IconButton, Input } from '@scratch-pages/ui'
import { useRef, useState } from 'react'
import {
  answerLimit,
  type StudyQuestion,
  questionLimit,
  type QuestionUpdate,
} from '@prototype/src/features/study/study-question-client'
import { useQuestionDetails } from './questions/question-details'
import { useWordFormFocus } from './mushaf/use-word-form-focus'
import { usePrivateImage } from './questions/private-image'
import { useReadingEdition } from '@prototype/src/app/reading-settings'
import { getStudyPassageWord } from '@prototype/src/features/study/study-mushaf-location'
import {
  formatPassage,
  studyPassageKey,
} from '@prototype/src/features/study/study-passages'
import {
  LocationPicker,
  type EditorLocation,
} from './questions/location-picker'
import { EditorExcerpt } from './questions/editor-excerpt'
import { SavedExcerpts } from './questions/saved-excerpts'
import {
  editorClass,
  fieldClass,
  getEditorText,
  useRetryFocus,
} from './questions/editor-section'

type EditProps = {
  readonly question: StudyQuestion
  readonly onUpdate: (changes: QuestionUpdate) => Promise<void>
}

export function StudyQuestionEditor({
  question,
  onStartEdit,
  onUpdate,
}: EditProps & {
  readonly onStartEdit: () => void
}) {
  const [editing, setEditing] = useState<StudyQuestion>()
  const editButton = useRef<HTMLButtonElement>(null)

  function closeEditor() {
    setEditing(undefined)

    requestAnimationFrame(() => {
      if (document.activeElement === document.body) editButton.current?.focus()
    })
  }

  if (editing)
    return (
      <EditForm
        question={editing}
        onUpdate={onUpdate}
        onClose={closeEditor}
        conflict={editing.answer_revision !== question.answer_revision}
      />
    )

  return (
    <Button
      icon="edit"
      variant="ghost"
      size="compact"
      ref={editButton}
      onClick={() => {
        onStartEdit()
        setEditing(question)
      }}
    >
      Edit question
    </Button>
  )
}

function EditForm({
  question,
  onUpdate,
  onClose,
  conflict,
}: EditProps & {
  readonly onClose: () => void
  readonly conflict: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const title = useWordFormFocus<HTMLInputElement>(undefined)
  const retry = failed && !conflict
  const saveButton = useRetryFocus(retry && !busy)
  const details = useQuestionDetails(busy, question)
  const image = usePrivateImage(busy, question)
  const edition = useReadingEdition()
  const [selecting, setSelecting] = useState(false)
  const [added, setAdded] = useState<readonly EditorLocation[]>([])
  const addButton = useRef<HTMLButtonElement>(null)

  function closePicker() {
    setSelecting(false)
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) addButton.current?.focus()
    })
  }

  function linkLocation(item: EditorLocation) {
    const passages = [
      ...(question.passages ?? []),
      ...added.map(({ passage }) => passage),
    ]

    if (
      !passages.some(
        (passage) => studyPassageKey(passage) === studyPassageKey(item.passage),
      )
    )
      setAdded([...added, item])

    closePicker()
  }

  async function saveChanges(form: HTMLFormElement) {
    if (busy || conflict) return

    const fields = new FormData(form)
    const displayTitle =
      getEditorText(fields, 'title', question.display_title) || null
    const answer = getEditorText(fields, 'answer', question.answer) || null
    const supporting = details.readDetails(form, fields, answer)

    if (!supporting) return

    setBusy(true)

    try {
      const attachment = await image.readImage(fields)

      if (!attachment) return

      const changes: QuestionUpdate = {
        ...supporting,
        ...attachment,
        ...(added.length > 0 && {
          passages: [
            ...(question.passages ?? []),
            ...added.map(({ passage }) => passage),
          ],
        }),
        ...(displayTitle !== (question.display_title ?? null) && {
          display_title: displayTitle,
        }),
        ...(answer !== question.answer && { answer }),
      }

      if (Object.keys(changes).length > 0) await onUpdate(changes)

      onClose()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-full min-w-0">
      {selecting && (
        <LocationPicker
          edition={question.edition ?? edition}
          onCancel={closePicker}
          onLink={linkLocation}
        />
      )}

      <div hidden={selecting}>
        <form
          aria-label="Edit question"
          className={editorClass}
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void saveChanges(event.currentTarget)
          }}
        >
          <header className="flex items-center gap-2 text-ui-primary">
            <IconButton
              icon="back"
              label="Cancel edit"
              disabled={busy}
              onClick={onClose}
            />

            <h2 className="m-0 grow font-ui-heading text-xl">Edit question</h2>

            <Button
              variant="ghost"
              className="text-ui-primary!"
              ref={saveButton}
              type="submit"
              disabled={busy || conflict}
              aria-label={retry ? 'Retry changes' : 'Save changes'}
            >
              {retry ? 'Retry' : 'Save'}
            </Button>
          </header>

          {conflict && (
            <p role="alert">
              This answer changed. Copy your edits, then cancel and reopen the
              editor to see the latest answer.
            </p>
          )}

          {retry && (
            <p role="alert">
              Could not save changes. Your edits are still here. Try again.
            </p>
          )}

          <SavedExcerpts question={question} />

          <div className="grid gap-1">
            <label htmlFor="study-display-title">Display title</label>

            <Input
              id="study-display-title"
              name="title"
              ref={title}
              dir="auto"
              placeholder={question.question}
              defaultValue={question.display_title ?? ''}
              maxLength={questionLimit}
              disabled={busy}
              className={fieldClass}
            />
          </div>

          {added.map(({ passage, words }) => (
            <EditorExcerpt
              key={studyPassageKey(passage)}
              reference={formatPassage(passage)}
              words={words}
              selected={getStudyPassageWord(passage)}
            />
          ))}

          <Button
            icon="add"
            ref={addButton}
            variant="ghost"
            className="justify-self-start text-ui-primary!"
            disabled={busy}
            onClick={() => setSelecting(true)}
          >
            Add location
          </Button>

          <div className="grid gap-1">
            <label htmlFor="study-edit-answer">Answer</label>

            <textarea
              id="study-edit-answer"
              name="answer"
              dir="auto"
              rows={3}
              defaultValue={question.answer ?? ''}
              maxLength={answerLimit}
              disabled={busy}
              className={fieldClass}
            />
          </div>

          {details.fields}

          {image.fields}
        </form>
      </div>
    </div>
  )
}
