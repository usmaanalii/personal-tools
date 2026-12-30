import { Button, IconButton, Input } from '@scratch-pages/ui'
import { EditorExcerpt, type ExcerptWords } from './questions/editor-excerpt'
import {
  EditorSection,
  editorClass,
  fieldClass,
  focusEditorField,
  useRetryFocus,
} from './questions/editor-section'
import { usePrivateImage } from './questions/private-image'
import { useQuestionDetails } from './questions/question-details'
import { type RefObject, useEffect, useRef, useState } from 'react'
import {
  LocationPicker,
  type EditorLocation,
} from './questions/location-picker'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'
import {
  getAayahReference,
  getStudyPassageWord,
} from '@prototype/src/features/study/study-mushaf-location'
import { useWordFormFocus } from './mushaf/use-word-form-focus'
import {
  type CapturedStudyPassage,
  confirmPassages,
  describeStudyLocation,
  formatPassage,
  studyPassageKey,
} from '@prototype/src/features/study/study-passages'
import {
  answerLimit,
  questionLimit,
  type QuestionContent,
} from '@prototype/src/features/study/study-question-client'

export function StudyQuestionForm({
  passage,
  words,
  followUp,
  busy,
  saveFailed,
  onSave,
  onCancel,
  locationPicker,
}: {
  readonly passage?: MushafWordActivation | undefined
  readonly words: ExcerptWords
  readonly followUp?: boolean
  readonly busy: boolean
  readonly saveFailed: boolean
  readonly onSave: (
    content: QuestionContent,
    wholeAayah: boolean,
  ) => Promise<'review' | undefined>
  readonly onCancel: () => void
  readonly locationPicker: {
    readonly edition: CapturedStudyPassage['location']['edition']
    readonly locations: readonly EditorLocation[]
    readonly active: boolean
    readonly buttonRef: RefObject<HTMLButtonElement | null>
    readonly onToggle: (() => void) | undefined
    readonly onLink: (location: EditorLocation) => void
    readonly onRemove: (key: string) => void
  }
}) {
  const [selecting, setSelecting] = useState(false)
  const questionInput = useWordFormFocus<HTMLInputElement>(passage)
  const [whole, setWhole] = useState(false)
  const heading = followUp ? 'New follow-up' : 'New question'
  const validation = useRef<AbortController>(null)
  const [submitted, setSubmitted] = useState<{
    readonly content: QuestionContent
    readonly wholeAayah: boolean
  }>()
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<{
    readonly field?: 'question' | 'passages'
    readonly message: string
  }>()
  const disabled = busy || reading
  const retryButton = useRetryFocus(saveFailed && !disabled)
  const fieldsDisabled = disabled || Boolean(submitted)
  const details = useQuestionDetails(fieldsDisabled)
  const image = usePrivateImage(fieldsDisabled)
  const action = followUp ? 'Save follow-up' : 'Save question'
  const saveLabel = saveFailed ? 'Retry save' : action

  useEffect(() => {
    if (disabled || !error?.field) return

    const form = questionInput.current?.form
    const active = document.activeElement

    if (active !== document.body && !form?.contains(active)) return

    if (form) focusEditorField(form, error.field)
  }, [error, disabled, questionInput])

  useEffect(() => () => validation.current?.abort(), [])

  async function submit(form: HTMLFormElement) {
    const fields = new FormData(form)
    const wholeAayah = fields.get('scope') === 'aayah'
    const question = String(fields.get('question') ?? '').trim()
    const answer = String(fields.get('answer') ?? '').trim() || null

    if (!question) {
      setError({ field: 'question', message: 'Enter a question.' })
      return
    }

    const supporting = details.readDetails(form, fields, answer)

    if (!supporting) return

    setReading(true)
    setError(undefined)

    try {
      const controller = new AbortController()
      validation.current = controller
      const passages = await confirmPassages(
        String(fields.get('passages') ?? ''),
        controller.signal,
      )
      const attachment = await image.readImage(fields)

      if (controller.signal.aborted || !attachment) return

      const content = {
        ...supporting,
        question,
        answer,
        ...attachment,
        ...(passages.length > 0 && { passages }),
      }
      setSubmitted({ content, wholeAayah })
      const outcome = await onSave(content, wholeAayah)
      if (outcome === 'review') setSubmitted(undefined)
    } catch (cause) {
      setError({
        ...(cause instanceof RangeError && { field: 'passages' }),
        message:
          cause instanceof Error
            ? cause.message
            : 'Could not validate the question.',
      })
    } finally {
      setReading(false)
    }
  }

  function closePicker() {
    setSelecting(false)
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        locationPicker.buttonRef.current?.focus()
    })
  }

  return (
    <>
      {selecting && (
        <LocationPicker
          edition={locationPicker.edition}
          onCancel={closePicker}
          onPage={
            locationPicker.onToggle &&
            (() => {
              setSelecting(false)
              locationPicker.onToggle?.()
            })
          }
          onLink={(location) => {
            locationPicker.onLink(location)
            closePicker()
          }}
        />
      )}

      <div hidden={selecting}>
        <form
          aria-label={heading}
          noValidate
          className={editorClass}
          onSubmit={(event) => {
            event.preventDefault()

            if (disabled || locationPicker.active) return

            if (submitted) void onSave(submitted.content, submitted.wholeAayah)
            else void submit(event.currentTarget)
          }}
        >
          <header className="flex items-center gap-2 text-ui-primary">
            <IconButton
              type="button"
              icon="back"
              label="Cancel"
              disabled={disabled}
              onClick={onCancel}
            />

            <h2 className="m-0 grow font-ui-heading text-xl">{heading}</h2>

            <Button
              type="submit"
              variant="ghost"
              className="text-ui-primary!"
              aria-label={disabled ? 'Saving…' : saveLabel}
              ref={retryButton}
              disabled={disabled || locationPicker.active}
            >
              {saveFailed ? 'Retry' : 'Save'}
            </Button>
          </header>

          {saveFailed && (
            <p role="alert">
              Could not save your question. Your draft is still here. Try again.
            </p>
          )}

          {passage && (
            <fieldset
              className="grid min-w-0 gap-1 border-0 p-0"
              disabled={fieldsDisabled}
            >
              <legend className="sr-only">
                Attach to {getAayahReference(passage.ref)}
              </legend>

              <EditorExcerpt
                reference={getAayahReference(passage.ref)}
                words={words}
                selected={whole ? null : passage.ref}
              />

              <div className="flex flex-wrap gap-4">
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="scope"
                    value="word"
                    checked={!whole}
                    onChange={() => setWhole(false)}
                  />
                  Word{' '}
                  <bdi className="sr-only" lang="ar">
                    {passage.text}
                  </bdi>
                </label>

                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="scope"
                    value="aayah"
                    checked={whole}
                    onChange={() => setWhole(true)}
                  />{' '}
                  Aayah
                </label>
              </div>
            </fieldset>
          )}

          <div className="grid gap-1">
            <label htmlFor="study-question">
              {followUp ? 'Follow-up title' : 'Question'}
            </label>

            <Input
              id="study-question"
              name="question"
              ref={questionInput}
              aria-invalid={error?.field === 'question'}
              aria-describedby={
                error?.field === 'question' ? 'study-field-error' : undefined
              }
              dir="auto"
              maxLength={questionLimit}
              required
              disabled={fieldsDisabled}
              className={fieldClass}
            />
          </div>

          <div className="grid gap-2">
            {locationPicker.locations.length > 0 && (
              <ul aria-label="Additional locations" className="grid gap-2">
                {locationPicker.locations.map(({ passage, words }) => {
                  const key = studyPassageKey(passage)
                  const label = `${formatPassage(passage)} · ${describeStudyLocation(passage.location)}`

                  return (
                    <li key={key} className="grid min-w-0 gap-1">
                      <EditorExcerpt
                        reference={formatPassage(passage)}
                        words={words}
                        selected={getStudyPassageWord(passage)}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <bdi>{label}</bdi>

                        <Button
                          type="button"
                          variant="outline"
                          disabled={fieldsDisabled}
                          aria-label={`Remove location ${label}`}
                          onClick={() => locationPicker.onRemove(key)}
                        >
                          Remove
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}

            <Button
              icon={locationPicker.active ? 'close' : 'add'}
              size="compact"
              type="button"
              variant="ghost"
              ref={locationPicker.buttonRef}
              disabled={fieldsDisabled}
              className="justify-self-start text-ui-primary!"
              onClick={
                locationPicker.active
                  ? locationPicker.onToggle
                  : () => setSelecting(true)
              }
            >
              {locationPicker.active
                ? 'Cancel location selection'
                : 'Add location'}
            </Button>
          </div>

          <div className="grid gap-1">
            <label htmlFor="study-answer">Answer (optional)</label>

            <textarea
              id="study-answer"
              name="answer"
              dir="auto"
              rows={2}
              maxLength={answerLimit}
              disabled={fieldsDisabled}
              className={fieldClass}
            />
          </div>

          {details.fields}

          {image.fields}

          <EditorSection label="Enter references or ranges">
            <label htmlFor="study-passages">Confirmed passages</label>

            <Input
              id="study-passages"
              name="passages"
              dir="auto"
              aria-invalid={error?.field === 'passages'}
              aria-describedby={
                error?.field === 'passages'
                  ? 'study-passages-help study-field-error'
                  : 'study-passages-help'
              }
              disabled={fieldsDisabled}
            />

            <small id="study-passages-help">
              {passage
                ? 'Add other aayahs or ranges'
                : 'Optional. Enter aayahs or ranges'}{' '}
              separated by commas, for example 20:112, 20:118–119.
            </small>
          </EditorSection>

          {error && (
            <p id="study-field-error" role="alert">
              {error.message}
            </p>
          )}
        </form>
      </div>
    </>
  )
}
