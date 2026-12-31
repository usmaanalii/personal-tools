import { Button, Input } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import {
  imageDescriptionLimit,
  imageSizeLimit,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import {
  EditorSection,
  focusEditorField,
  getEditorText,
} from './editor-section'

const imageTypes = ['image/png', 'image/jpeg', 'image/webp']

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

export function usePrivateImage(disabled: boolean, question?: StudyQuestion) {
  const picker = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [error, setError] = useState<{
    readonly field: 'image' | 'description'
    readonly message: string
  }>()
  const attached = Boolean(file || question?.image_data)

  useEffect(() => {
    const form = picker.current?.form

    if (disabled || !error || !form) return

    const active = document.activeElement

    if (active === document.body || form.contains(active))
      focusEditorField(form, error.field)
  }, [disabled, error])

  async function readImage(fields: FormData) {
    const description = getEditorText(
      fields,
      'description',
      question?.image_description,
    )
    setError(undefined)

    if (attached && !description) {
      setError({ field: 'description', message: 'Describe the image.' })
      return
    }

    if (!file && question) {
      return description !== (question.image_description ?? '')
        ? { image_description: description }
        : {}
    }

    try {
      return {
        image_data: file ? await readStudyImage(file) : null,
        image_description: file ? description : null,
      }
    } catch (cause) {
      setError({
        field: 'image',
        message:
          cause instanceof Error ? cause.message : 'Could not read the image.',
      })
      return
    }
  }

  const fields = (
    <EditorSection label={attached ? 'Private image · 1' : 'Private image'}>
      <input
        ref={picker}
        aria-label="Private image (optional)"
        type="file"
        hidden
        accept={imageTypes.join(',')}
        disabled={disabled}
        onChange={({ currentTarget }) => {
          const selected = currentTarget.files?.[0]

          if (!selected) return

          setFile(selected)
          setError(undefined)
        }}
      />

      <Button
        name="image"
        icon="add"
        variant="ghost"
        disabled={disabled}
        className="justify-self-start px-0! text-ui-primary!"
        onClick={() => picker.current?.click()}
        aria-invalid={error?.field === 'image'}
        aria-describedby={
          error?.field === 'image'
            ? 'study-image-limit study-image-error'
            : 'study-image-limit'
        }
      >
        Add image
      </Button>

      <small id="study-image-limit">PNG, JPEG or WebP, up to 256 KiB.</small>

      {file && (
        <p role="status" className="m-0 wrap-anywhere">
          {file.name}
        </p>
      )}

      {!file && question?.image_data && (
        <img
          src={question.image_data}
          alt={question.image_description ?? ''}
          className="max-h-40 max-w-full object-contain"
        />
      )}

      {attached && (
        <div className="grid gap-1">
          <label htmlFor="study-image-description">Image description</label>

          <Input
            id="study-image-description"
            name="description"
            defaultValue={question?.image_description ?? ''}
            aria-invalid={error?.field === 'description'}
            aria-describedby={
              error?.field === 'description' ? 'study-image-error' : undefined
            }
            dir="auto"
            maxLength={imageDescriptionLimit}
            required
            disabled={disabled}
          />
        </div>
      )}

      {error && (
        <p id="study-image-error" role="alert">
          {error.message}
        </p>
      )}
    </EditorSection>
  )

  return { fields, readImage }
}
