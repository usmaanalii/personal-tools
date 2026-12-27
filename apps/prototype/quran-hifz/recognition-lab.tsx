import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  pageCount,
  validPage,
} from '@prototype/src/features/mushaf/mushaf-pages'
import {
  MushafPage,
  type WordReference,
} from '@prototype/src/features/mushaf/mushaf-page'
import {
  bookTitle,
  field,
  paragraph,
  primaryButton,
  subheading,
} from './recitation-styles'
import { recognise, type Mark } from './recognition'
import { readPageNumber } from './page-number'

const messages = {
  empty: '',
  checking: 'Checking the printed page…',
  failed: 'Cannot read this image. Enter marks manually.',
  unmatched: 'Cannot align this image. Enter marks manually.',
  unmarked: 'Page aligned. No coloured marks detected.',
  matched: 'Unverified matches. Check each word.',
}

export function RecognitionLab() {
  const [entered, setEntered] = useState('')
  const [detected, setDetected] = useState<string>()
  const pageNumber = Number(detected ?? entered)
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

    setDetected(undefined)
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

  const inspect = useCallback(
    async (file: File) => {
      discard()
      const selection = generation.current
      const canvas = preview.current
      const context = canvas?.getContext('2d', { willReadFrequently: true })

      if (!canvas || !context) return setStatus('failed')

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

        if (!validPage(Number(entered))) setDetected(readPageNumber(context))

        setStatus('checking')
      } catch {
        if (selection !== generation.current) return

        canvas.width = 0
        setStatus('failed')
      }
    },
    [discard, entered],
  )

  useLayoutEffect(() => {
    function paste(event: ClipboardEvent) {
      const file = Array.from(event.clipboardData?.files ?? []).find((file) =>
        file.type.startsWith('image/'),
      )

      if (!file) return

      event.preventDefault()
      void inspect(file)
    }

    window.addEventListener('paste', paste)

    return () => window.removeEventListener('paste', paste)
  }, [inspect])

  const analyse = useCallback(() => {
    const canvas = preview.current
    const context = canvas?.getContext('2d', { willReadFrequently: true })
    const page = sheet.current

    if (status !== 'checking' || !canvas || !context || !page) return

    try {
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
      canvas.width = 0
      setStatus('failed')
    }
  }, [status])

  return (
    <main className="mx-auto min-h-screen max-w-5xl bg-book-paper p-4 font-[system-ui,sans-serif] leading-normal text-book-ink sm:p-8 book-focus:outline-3 book-focus:outline-solid book-focus:outline-offset-2 book-focus:outline-book-mark">
      <h1 className={bookTitle}>Check recitation marks</h1>

      <p className={paragraph}>
        Paste or choose a full screenshot with the page number visible. The
        lines should match the reference page. The image stays on this device.
      </p>

      <label className={field}>
        Page number
        <input
          className="mb-3 min-h-11 w-24"
          type="number"
          inputMode="numeric"
          min={1}
          max={pageCount}
          value={detected ?? entered}
          onChange={(event) => {
            const value = event.currentTarget.value
            setMarks([])

            if (!hasPreview) return setEntered(value)

            setDetected(value)
            setStatus('checking')
          }}
        />
      </label>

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

          <p role="status">
            {hasPreview && !validPage(pageNumber)
              ? `Enter a page from 1 to ${pageCount} to check this image.`
              : messages[status]}
          </p>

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

        {validPage(pageNumber) && (
          <section aria-label={`Reference page ${pageNumber}`} ref={sheet}>
            <MushafPage
              number={pageNumber}
              onPageReady={analyse}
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
        )}
      </div>
    </main>
  )
}
