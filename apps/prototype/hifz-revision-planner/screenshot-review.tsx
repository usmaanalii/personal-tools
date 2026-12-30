import { AayahRows } from './passage-history'
import { Icon } from '@scratch-pages/ui'
import { useLayoutEffect, useRef, useState, useEffectEvent } from 'react'
import {
  MushafPage,
  type WordReference,
} from '@prototype/src/features/mushaf/mushaf-page'
import { containsWord, type Entry } from './enrolment'
import { recognise, type Mark } from './recognition'
import { readPageNumber } from './page-number'
import { backButton, outlineButton, primaryButton } from './recitation-styles'

const unclear =
  'Page number unclear. Check the image before using the scheduled page.'

export function ScreenshotReview({
  record,
  onChecking,
  onMarks,
  onCancel,
  replacing,
  editingTime,
  disabled,
}: {
  readonly record: Entry
  readonly onChecking: (checking: boolean) => void
  readonly onMarks: (marks: Mark[], added: string) => void
  readonly onCancel: () => void
  readonly replacing: boolean
  readonly editingTime: boolean
  readonly disabled: boolean
}) {
  const [zoom, setZoom] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const [choosing, setChoosing] = useState(!replacing)
  const [pending, setPending] = useState<Mark[]>()
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState('')
  const backup = useRef<HTMLCanvasElement | null>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const words = useRef(new Map<WordReference, HTMLElement>())
  const selection = useRef(0)
  const [aligning, setAligning] = useState(false)
  const [message, setMessage] = useState('')

  useLayoutEffect(() => {
    const canvas = preview.current

    function release() {
      selection.current++

      if (canvas) canvas.width = 0
      backup.current = null
      setPending(undefined)
      setAdded('')
      setAligning(false)
      setBusy(false)
      onChecking(false)
      setMessage('')
    }

    window.addEventListener('pagehide', release)

    return () => {
      window.removeEventListener('pagehide', release)
      release()
    }
  }, [onChecking])

  function checkPage(
    canvas: HTMLCanvasElement,
    image: ImageBitmap,
    id: number,
  ) {
    try {
      if (id !== selection.current) return

      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d', { willReadFrequently: true })

      if (!context) throw new Error('No image context')

      context.drawImage(image, 0, 0)
      const page = readPageNumber(context)

      if (Number(page) === record.page) return setAligning(true)

      setBusy(false)
      onChecking(replacing)
      setMessage(
        page
          ? `Screenshot shows page ${page}. Choose page ${record.page} or enter marks manually.`
          : unclear,
      )
    } finally {
      image.close()
    }
  }

  async function inspect(file: Blob) {
    const canvas = preview.current

    if (!canvas) return

    const id = ++selection.current
    if (replacing && canvas.width && !backup.current) {
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d')?.drawImage(canvas, 0, 0)
      backup.current = copy
    }
    setZoom(false)
    setAdded(new Date().toISOString())
    setChoosing(true)
    setPending(undefined)
    setBusy(true)
    canvas.width = 0
    setAligning(false)
    onChecking(true)
    setMessage('Checking screenshot…')

    try {
      checkPage(canvas, await createImageBitmap(file), id)
    } catch {
      if (id !== selection.current) return

      canvas.width = 0
      setBusy(false)
      onChecking(false)
      setMessage(
        'Cannot read this image. Choose a PNG or JPEG, or enter marks manually.',
      )
    }
  }

  function analyse() {
    const canvas = preview.current
    const context = canvas?.getContext('2d')
    const page = sheet.current

    if (!canvas || !context || !page) return

    setAligning(false)
    setBusy(false)
    onChecking(replacing)

    try {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
      const matches = recognise(
        pixels,
        page.getBoundingClientRect(),
        words.current,
      )

      if (!matches)
        return setMessage('Cannot align this image. Enter marks manually.')

      const marks = matches.filter(({ ref }) => containsWord(record, ref))
      const unique = new Map(marks.map((mark) => [mark.ref, mark]))
      if (replacing) {
        setPending([...unique.values()])
      } else {
        setChoosing(false)
        onMarks([...unique.values()], added)
      }
      setMessage(
        marks.length
          ? 'Check the highlighted words before saving.'
          : 'No marks detected in this passage. Check the image before saving.',
      )
    } catch {
      setMessage('Cannot check this screenshot. Enter marks manually.')
    }
  }

  function cancel() {
    selection.current++
    setChoosing(false)
    setPending(undefined)
    setBusy(false)
    setAligning(false)
    setMessage('')
    onChecking(false)
    const canvas = preview.current
    const previous = backup.current
    if (canvas && added) {
      canvas.width = previous?.width ?? 0
      if (previous) {
        canvas.height = previous.height
        canvas.getContext('2d')?.drawImage(previous, 0, 0)
      }
    }
    backup.current = null
    setAdded('')
  }

  async function paste() {
    const id = ++selection.current
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const mime = item.types.find(
          (type) => type === 'image/png' || type === 'image/jpeg',
        )
        if (!mime) continue
        const image = await item.getType(mime)
        if (id === selection.current) await inspect(image)
        return
      }
      if (id === selection.current)
        setMessage('Copy a PNG or JPEG first, or use Upload image.')
    } catch {
      if (id === selection.current)
        setMessage(
          'Paste unavailable. Allow clipboard access, paste directly or use Upload image.',
        )
    }
  }
  const receive = useEffectEvent((event: ClipboardEvent) => {
    const input = picker.current
    if (
      disabled ||
      busy ||
      !input ||
      input.parentElement?.closest('[hidden],details:not([open])') ||
      (document.activeElement?.closest('form') &&
        document.activeElement.closest('form') !== input.form) ||
      (!document.activeElement?.closest('form') &&
        document.querySelectorAll('input[aria-label="Screenshot"]').length >
          1 &&
        !input.form?.closest('#active-reading')) ||
      (document.querySelector('[role=dialog]') &&
        !input.closest('[role=dialog]'))
    )
      return
    const file = Array.from(event.clipboardData?.files ?? []).find((file) =>
      file.type.startsWith('image/'),
    )
    if (file && !event.defaultPrevented) {
      event.preventDefault()
      void inspect(file)
    }
  })
  useLayoutEffect(() => {
    const listener = (event: ClipboardEvent) => receive(event)
    window.addEventListener('paste', listener)
    return () => window.removeEventListener('paste', listener)
  }, [])

  return (
    <>
      <div className="w-full min-w-0">
        <input
          hidden
          aria-label="Screenshot"
          ref={picker}
          type="file"
          accept="image/png,image/jpeg"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void inspect(file)
          }}
        />

        {choosing ? (
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy || disabled}
                className={primaryButton}
                onClick={paste}
              >
                <Icon name="copy" />
                Paste image
              </button>

              <button
                type="button"
                disabled={busy || disabled}
                className={outlineButton}
                onClick={() => picker.current?.click()}
              >
                <Icon name="add" />
                Upload image
              </button>
            </div>

            <small className="text-book-muted">
              Full page {record.page} with the page number. Image stays on this
              device.
            </small>

            {replacing && !pending && (
              <button type="button" className={backButton} onClick={cancel}>
                Cancel change
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            className={backButton}
            disabled={disabled}
            onClick={() => {
              setChoosing(true)
              setAdded('')
              setMessage('')
            }}
          >
            <Icon name="retry" />
            Change image
          </button>
        )}

        <p role="status" className="m-0 text-sm text-book-mark">
          {message}
        </p>

        {message === unclear && (
          <button
            type="button"
            className={backButton}
            onClick={() => {
              setMessage('Checking screenshot…')
              setBusy(true)
              onChecking(true)
              setAligning(true)
            }}
          >
            Use page {record.page}
          </button>
        )}
      </div>

      {aligning && (
        <div inert className="invisible fixed left-0 top-0 w-96" ref={sheet}>
          <MushafPage
            number={record.page}
            onPageReady={analyse}
            onWordActivate={() => {}}
            onWordElement={(ref, element) => {
              if (element) words.current.set(ref, element)
              else words.current.delete(ref)
            }}
          />
        </div>
      )}

      <div
        className={`w-full bg-book-paper has-[canvas[width='0']]:hidden ${editingTime ? '' : 'sticky top-0 z-10'}`}
      >
        <section
          aria-label="Scroll screenshot"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard readers scroll the image independently of the marks.
          tabIndex={0}
          className={`w-full overflow-y-auto border-0 border-b border-solid border-book-rule bg-book-paper ${zoom ? 'max-h-[32dvh]' : ''}`}
        >
          <canvas
            ref={preview}
            role="img"
            aria-label="Screenshot preview"
            width={0}
            className={`mx-auto block h-auto w-full max-w-lg ${zoom ? '' : 'max-h-[48dvh] object-contain'}`}
          />
        </section>

        <button
          type="button"
          className={`${backButton} mt-0! text-sm!`}
          onClick={() => setZoom(!zoom)}
        >
          <Icon name="search" />

          {zoom ? 'Fit full page' : 'Zoom in'}
        </button>
      </div>

      {pending && (
        <div className="grid w-full gap-2">
          <strong>
            New marks · {pending.length}{' '}
            {pending.length === 1 ? 'word' : 'words'}
          </strong>

          <AayahRows page={record} marks={pending} />

          <small>Replacing the marks keeps your recitation time.</small>

          <div className="flex flex-wrap items-center justify-between">
            <button type="button" className={backButton} onClick={cancel}>
              Cancel change
            </button>

            <button
              type="button"
              className={primaryButton}
              onClick={() => {
                onMarks(pending, added)
                setPending(undefined)
                setChoosing(false)
                onChecking(false)
                backup.current = null
              }}
            >
              Replace marks
            </button>
          </div>
        </div>
      )}

      {added && !pending && !replacing && (
        <button type="button" className={backButton} onClick={onCancel}>
          Cancel review
        </button>
      )}
    </>
  )
}
