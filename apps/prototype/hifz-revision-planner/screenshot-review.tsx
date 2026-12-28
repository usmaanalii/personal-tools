import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  MushafPage,
  type WordReference,
} from '@prototype/src/features/mushaf/mushaf-page'
import { containsWord, type Entry } from './enrolment'
import { recognise, type Mark } from './recognition'
import { readPageNumber } from './page-number'
import { backButton } from './recitation-styles'

const unclear =
  'Page number unclear. Check the image before using the scheduled page.'

type SampleImage = { readonly url: string; readonly page: Entry['page'] }
export const SampleScreenshot = createContext<SampleImage | null>(null)

export function ScreenshotReview({
  picker,
  onReset,
  record,
  onChecking,
  onMarks,
  onCancel,
}: {
  readonly record: Entry
  readonly onChecking: (checking: boolean) => void
  readonly onMarks: (marks: Mark[]) => void
  readonly picker: React.RefObject<HTMLInputElement | null>
  readonly onReset: () => void
  readonly onCancel: () => void
}) {
  const preview = useRef<HTMLCanvasElement>(null)
  const sample = useContext(SampleScreenshot)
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

      setAligning(false)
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
    samplePage: number | undefined,
  ) {
    try {
      if (id !== selection.current) return

      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d', { willReadFrequently: true })

      if (!context) throw new Error('No image context')

      context.drawImage(image, 0, 0)
      const page = samplePage ?? readPageNumber(context)

      if (Number(page) === record.page) return setAligning(true)

      onChecking(false)
      setMessage(
        page
          ? `Screenshot shows page ${page}. Choose page ${record.page} or enter marks manually.`
          : unclear,
      )
    } finally {
      image.close()
    }
  }

  async function inspect(file: File | SampleImage) {
    const canvas = preview.current

    if (!canvas) return

    const id = ++selection.current
    canvas.width = 0
    setAligning(false)
    onChecking(true)
    setMessage('Checking screenshot…')
    onReset()

    try {
      const image =
        'url' in file
          ? await fetch(file.url).then((response) => response.blob())
          : file
      checkPage(
        canvas,
        await createImageBitmap(image),
        id,
        'url' in file ? file.page : undefined,
      )
    } catch {
      if (id !== selection.current) return

      canvas.width = 0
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
    onChecking(false)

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
      onMarks([...unique.values()])
      setMessage(
        marks.length
          ? 'Unverified marks. Check each word and add any history colours.'
          : 'No marks detected in this passage. Check the image before saving.',
      )
    } catch {
      setMessage('Cannot check this screenshot. Enter marks manually.')
    }
  }

  return (
    <>
      <div className="w-full min-w-0">
        {sample && (
          <button
            type="button"
            className={backButton}
            onClick={() => void inspect(sample)}
          >
            Use sample screenshot
          </button>
        )}

        <label className="block font-book-slab font-bold">
          Screenshot
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg"
            className="block w-full min-h-11 file:min-h-11"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''

              if (file) void inspect(file)
            }}
          />
        </label>

        <p className="m-0 text-sm text-book-muted">
          Choose a full page matching this passage. The image stays on this
          device and replaces draft marks.
        </p>

        <p role="status" className="m-0 text-book-mark">
          {message}
        </p>

        {message === unclear && (
          <button
            type="button"
            className={backButton}
            onClick={() => {
              setMessage('Checking screenshot…')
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

      <section
        aria-label="Scroll screenshot"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard readers scroll the image independently of the marks.
        tabIndex={0}
        className="sticky top-0 z-10 max-h-[32dvh] w-full overflow-y-auto border-0 border-b border-solid border-book-rule bg-book-paper has-[canvas[width='0']]:hidden"
      >
        <canvas
          ref={preview}
          role="img"
          aria-label="Screenshot preview"
          width={0}
          className="mx-auto block h-auto w-full max-w-lg"
        />
      </section>

      <button type="button" className={backButton} onClick={onCancel}>
        Cancel review
      </button>
    </>
  )
}
