import { Button, Input } from '@scratch-pages/ui'
import { type Ref, useEffect, useRef, useState } from 'react'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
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
  imageDescriptionLimit,
  imageSizeLimit,
  questionLimit,
  type QuestionContent,
} from '@prototype/src/features/study/study-question-client'

const imageTypes = ['image/png', 'image/jpeg', 'image/webp']
const fieldClass =
  'w-full rounded-ui-control border border-ui-border bg-ui-background px-3 py-2'

export async function readStudyImage(file: File) {
  if (
    !imageTypes.includes(file.type) ||
    file.size === 0 ||
    file.size > imageSizeLimit
  )
    throw new Error('Choose a PNG, JPEG or WebP image up to 256 KiB.')

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read the image.'))
    }
    reader.onerror = () => reject(new Error('Could not read the image.'))
    reader.readAsDataURL(file)
  })
}

export function StudyQuestionForm({
  passage,
  followUp,
  busy,
  saveFailed,
  onSave,
  onCancel,
  locationPicker,
}: {
  readonly passage?: MushafWordActivation | undefined
  readonly followUp?: boolean
  readonly busy: boolean
  readonly saveFailed: boolean
  readonly onSave: (
    content: QuestionContent,
    wholeAayah: boolean,
  ) => Promise<'review' | undefined>
  readonly onCancel: () => void
  readonly locationPicker?:
    | {
        readonly locations: readonly CapturedStudyPassage[]
        readonly active: boolean
        readonly buttonRef: Ref<HTMLButtonElement>
        readonly onToggle: () => void
        readonly onRemove: (key: string) => void
      }
    | undefined
}) {
  const questionInput = useWordFormFocus<HTMLInputElement>(passage)
  const retryButton = useRef<HTMLButtonElement>(null)
  const validation = useRef<AbortController>(null)
  const [file, setFile] = useState<File>()
  const [submitted, setSubmitted] = useState<{
    readonly content: QuestionContent
    readonly wholeAayah: boolean
  }>()
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<{
    readonly field?: 'question' | 'description' | 'image' | 'passages'
    readonly message: string
  }>()
  const disabled = busy || reading
  const fieldsDisabled = disabled || Boolean(submitted)
  const action = followUp ? 'Save follow-up' : 'Save question'
  const saveLabel = saveFailed ? 'Retry save' : action

  useEffect(() => {
    if (disabled || !error?.field) return

    const form = questionInput.current?.form
    const active = document.activeElement

    if (active !== document.body && !form?.contains(active)) return

    const field = form?.elements.namedItem(error.field)

    if (field instanceof HTMLInputElement) field.focus()
  }, [error, disabled, questionInput])

  useEffect(() => () => validation.current?.abort(), [])

  useEffect(() => {
    if (saveFailed && !disabled && document.activeElement === document.body)
      retryButton.current?.focus()
  }, [saveFailed, disabled])

  async function submit(form: HTMLFormElement) {
    const fields = new FormData(form)
    const wholeAayah = fields.get('scope') === 'aayah'
    const question = String(fields.get('question') ?? '').trim()
    const answer = String(fields.get('answer') ?? '').trim() || null
    const imageDescription = file
      ? String(fields.get('description') ?? '').trim()
      : null

    if (!question) {
      setError({ field: 'question', message: 'Enter a question.' })
      return
    }

    if (imageDescription === '') {
      setError({ field: 'description', message: 'Describe the image.' })
      return
    }

    setReading(true)
    setError(undefined)

    try {
      const controller = new AbortController()
      validation.current = controller
      const passages = await confirmPassages(
        String(fields.get('passages') ?? ''),
        controller.signal,
      )
      const imageData = file
        ? await readStudyImage(file).catch((cause: unknown) => {
            setError({
              field: 'image',
              message:
                cause instanceof Error
                  ? cause.message
                  : 'Could not read the image.',
            })
            return undefined
          })
        : null

      if (controller.signal.aborted || imageData === undefined) return

      const content = {
        question,
        answer,
        image_data: imageData,
        image_description: imageDescription,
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

  return (
    <form
      className="grid gap-3 rounded-ui-card border border-ui-border bg-ui-surface p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (disabled || locationPicker?.active) return

        if (submitted) void onSave(submitted.content, submitted.wholeAayah)
        else void submit(event.currentTarget)
      }}
    >
      {passage && (
        <fieldset className="grid gap-2 border-0 p-0" disabled={fieldsDisabled}>
          <legend className="font-semibold">
            Attach to {getAayahReference(passage.ref)}
          </legend>

          <div className="flex flex-wrap gap-4">
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="scope" value="word" defaultChecked />
              Word <bdi lang="ar">{passage.text}</bdi>
            </label>

            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="scope" value="aayah" /> Aayah
            </label>
          </div>
        </fieldset>
      )}

      {locationPicker && (
        <div className="grid gap-2">
          {locationPicker.locations.length > 0 && (
            <ul aria-label="Additional locations" className="grid gap-2">
              {locationPicker.locations.map((passage) => {
                const key = studyPassageKey(passage)
                const label = `${formatPassage(passage)} · ${describeStudyLocation(passage.location)}`
                return (
                  <li key={key} className="flex flex-wrap items-center gap-2">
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
            onClick={locationPicker.onToggle}
          >
            {locationPicker.active
              ? 'Cancel location selection'
              : 'Add location'}
          </Button>
        </div>
      )}

      <div className="grid gap-1">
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
      </div>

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
        />
      </div>

      <div className="grid gap-1">
        <label htmlFor="study-answer">Answer (optional)</label>

        <textarea
          id="study-answer"
          name="answer"
          dir="auto"
          rows={3}
          maxLength={answerLimit}
          disabled={fieldsDisabled}
          className={fieldClass}
        />
      </div>

      <div className="grid gap-1">
        <label htmlFor="study-image">Private image (optional)</label>

        <input
          id="study-image"
          name="image"
          type="file"
          accept={imageTypes.join(',')}
          aria-invalid={error?.field === 'image'}
          aria-describedby={
            error?.field === 'image'
              ? 'study-image-limit study-field-error'
              : 'study-image-limit'
          }
          className="w-full"
          disabled={fieldsDisabled}
          onChange={(event) => setFile(event.currentTarget.files?.[0])}
        />

        <small id="study-image-limit">PNG, JPEG or WebP, up to 256 KiB.</small>
      </div>

      {file && (
        <div className="grid gap-1">
          <label htmlFor="study-image-description">Image description</label>

          <Input
            id="study-image-description"
            name="description"
            aria-invalid={error?.field === 'description'}
            aria-describedby={
              error?.field === 'description' ? 'study-field-error' : undefined
            }
            dir="auto"
            maxLength={imageDescriptionLimit}
            required
            disabled={fieldsDisabled}
          />
        </div>
      )}

      {error && (
        <p id="study-field-error" role="alert">
          {error.message}
        </p>
      )}

      {saveFailed && (
        <p role="alert">Could not save your question. Try again.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          icon={saveFailed ? 'retry' : undefined}
          size="compact"
          type="submit"
          ref={retryButton}
          disabled={disabled || locationPicker?.active}
        >
          {disabled ? 'Saving…' : saveLabel}
        </Button>

        <Button
          icon="close"
          size="compact"
          type="button"
          variant="ghost"
          disabled={disabled}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}
