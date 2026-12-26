import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  MushafPage,
  type WordReference,
} from '@prototype/src/features/mushaf/mushaf-page'
import {
  bookTitle,
  paragraph,
  primaryButton,
  subheading,
} from './recitation-styles'
import { recognise, type Mark } from './recognition'

const messages = {
  empty: '',
  failed: 'Cannot read this image. Enter marks manually.',
  unmatched: 'Cannot align this image. Enter marks manually.',
  unmarked: 'Page aligned. No coloured marks detected.',
  matched: 'Unverified matches. Check each word.',
}

export function RecognitionLab() {
  const words = useRef(new Map<WordReference, HTMLElement>())
  const sheet = useRef<HTMLElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const [marks, setMarks] = useState<readonly Mark[]>([])
  const [status, setStatus] = useState<keyof typeof messages>('empty')
  const hasPreview = status !== 'empty' && status !== 'failed'
  const picker = useRef<HTMLInputElement>(null)
  const generation = useRef(0)

  const discard = useCallback(() => {
    generation.current++

    if (preview.current) preview.current.width = 0

    setMarks([])
    setStatus('empty')
  }, [])

  useLayoutEffect(() => {
    const input = picker.current

    input?.addEventListener('cancel', discard)
    window.addEventListener('pagehide', discard)

    return () => {
      input?.removeEventListener('cancel', discard)
      window.removeEventListener('pagehide', discard)
      discard()
    }
  }, [discard])

  async function inspect(file: File) {
    discard()
    const selection = generation.current
    const canvas = preview.current
    const context = canvas?.getContext('2d', { willReadFrequently: true })
    const page = sheet.current

    if (!canvas || !context || !page) return setStatus('failed')

    try {
      const image = await createImageBitmap(file)

      try {
        if (selection !== generation.current) return

        canvas.width = image.width
        canvas.height = image.height
        context.drawImage(image, 0, 0)
      } finally {
        image.close()
      }

      const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
      const result = recognise(
        pixels,
        page.getBoundingClientRect(),
        words.current,
      )

      setMarks(result ?? [])

      if (!result) return setStatus('unmatched')

      setStatus(result.length ? 'matched' : 'unmarked')
    } catch {
      if (selection !== generation.current) return

      canvas.width = 0
      setStatus('failed')
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl bg-book-paper p-4 font-[system-ui,sans-serif] leading-normal text-book-ink sm:p-8 book-focus:outline-3 book-focus:outline-solid book-focus:outline-offset-2 book-focus:outline-book-mark">
      <h1 className={bookTitle}>Check recitation marks</h1>

      <p className={paragraph}>
        QUL 1421H · Page 291. Choose a screenshot of the full sheet, without
        toolbars. The image stays on this device.
      </p>

      <label className="block font-bold">
        Screenshot
        <input
          ref={picker}
          className="mt-1 mb-3 block min-h-11 max-w-full file:min-h-11"
          type="file"
          accept="image/png,image/jpeg"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''

            if (file) void inspect(file)
          }}
        />
      </label>

      {hasPreview && (
        <button
          type="button"
          className={primaryButton}
          onClick={() => {
            discard()
            picker.current?.focus()
          }}
        >
          Discard image
        </button>
      )}

      <div className="mt-4 grid items-start gap-6 md:grid-cols-2">
        <div>
          <h2 className={subheading}>Possible marks</h2>

          <p role="status">{messages[status]}</p>

          <p>
            Select a word on the printed page to add a mistake or remove its
            marks.
          </p>

          <ul>
            {marks.map(({ kind, ref }) => (
              <li key={kind + ref}>
                {kind} · {ref}
              </li>
            ))}
          </ul>

          <canvas
            ref={preview}
            hidden={!hasPreview}
            role="img"
            aria-label="Screenshot preview"
            className="w-full"
          />
        </div>

        <section aria-label="QUL page 291" ref={sheet}>
          <MushafPage
            number={291}
            assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
            onWordElement={(ref, element) => {
              if (element) words.current.set(ref, element)
              else words.current.delete(ref)
            }}
            highlightedWords={marks.map((mark) => mark.ref)}
            onWordActivate={({ ref }) => {
              const remaining = marks.filter((mark) => mark.ref !== ref)

              if (remaining.length < marks.length) return setMarks(remaining)

              setMarks([...marks, { kind: 'Mistake', ref }])
            }}
            arrowKeyNavigation
          />
        </section>
      </div>
    </main>
  )
}
