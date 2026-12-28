import { useState } from 'react'
import {
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  Icon,
} from '@scratch-pages/ui'
import type { Chapter } from '@prototype/src/features/quran/quran-api'
import { checkRecovery, getLinkSchema, type Link } from './links'

export const action =
  'min-h-11 rounded-full border-0 bg-[#502256] px-5 text-base text-white disabled:opacity-60'
export const field =
  'mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-solid border-[#502256]/40 bg-white p-3 text-base text-inherit'
export const storageNote =
  'Links stay in this browser profile, visible to anyone using it. Clearing website data or low storage can erase them. Export after edits and keep originals separately.'

export function PassageFields({
  chapters,
  surah,
  first,
  last,
  focus,
}: {
  readonly chapters: readonly Chapter[]
  readonly surah: number
  readonly first: number
  readonly last: number
  readonly focus?: (node: HTMLSelectElement | null) => void
}) {
  return (
    <>
      <label>
        Surah
        <span className="relative block">
          <select
            ref={focus}
            className={`${field} appearance-none pr-11`}
            name="surah"
            defaultValue={surah}
          >
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-3 grid rotate-90 place-items-center"
          >
            <Icon name="next" />
          </span>
        </span>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label>
          First aayah
          <input
            className={field}
            inputMode="numeric"
            name="first"
            defaultValue={first}
          />
        </label>

        <label>
          Last aayah
          <input
            className={field}
            inputMode="numeric"
            name="last"
            defaultValue={last}
          />
        </label>
      </div>
    </>
  )
}

export function LinkSheet({
  chapters,
  surah,
  aayah,
  item,
  onSave,
}: {
  readonly chapters: readonly Chapter[]
  readonly surah: number
  readonly aayah: number
  readonly item?: Link
  readonly onSave: (link: Link) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<Link>()
  const [error, setError] = useState('')
  const [recovery, setRecovery] = useState('')
  const [busy, setBusy] = useState(false)
  const chapter = chapters.find((c) => c.id === preview?.surah)

  async function verify() {
    setBusy(true)
    setError('')

    try {
      const persistent = await checkRecovery(chapters)
      setRecovery(
        persistent
          ? 'Recovery passed. Persistent storage granted.'
          : 'Recovery passed. Storage may be cleared.',
      )
    } catch {
      setError('Recovery failed. Check browser storage and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!preview || !recovery || busy) return

    setBusy(true)

    try {
      await onSave(preview)
      setOpen(false)
    } catch (error) {
      setError(
        error instanceof DOMException && error.name === 'QuotaExceededError'
          ? 'Not enough space. Your draft is here. Free up space and try again.'
          : 'Link not saved. Your draft is here. Reopen if the library changed.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogRoot
      open={open}
      onOpenChange={(value) => {
        if (busy) return

        setOpen(value)
        setPreview(undefined)
        setError('')
      }}
    >
      <DialogTrigger className={action}>
        {item ? 'Edit link' : 'Add a link'}
      </DialogTrigger>

      <DialogContent
        overlayClassName="bg-[#28152e]/40!"
        className="top-auto! bottom-0! w-full! max-w-xl rounded-t-3xl! rounded-b-none! border-0 bg-[#f7edfa]! p-5 text-[#36173f]! **:box-border"
      >
        <div className="flex items-center justify-between">
          <DialogTitle className="m-0 text-2xl">
            {item ? 'Edit link' : 'Save a link'}
          </DialogTitle>

          <DialogClose
            disabled={busy}
            className="min-h-11 border-0 bg-transparent text-base text-inherit"
          >
            Cancel
          </DialogClose>
        </div>

        <form
          className="mt-3 grid gap-3"
          autoComplete="off"
          onChange={() => {
            setPreview(undefined)
            setError('')
          }}
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const result = getLinkSchema(chapters).safeParse({
              id: item?.id ?? crypto.randomUUID(),
              url: data.get('url'),
              reciter: data.get('reciter'),
              start: data.get('start'),
              surah: Number(data.get('surah')),
              first: Number(data.get('first')),
              last: Number(data.get('last')),
            })

            if (!result.success)
              return setError(
                result.error.issues.map((issue) => issue.message).join(' '),
              )

            setPreview(result.data)
          }}
        >
          <label>
            HTTPS link
            <input
              className={field}
              name="url"
              inputMode="url"
              placeholder="https://"
              defaultValue={item?.url}
            />
          </label>

          <PassageFields
            chapters={chapters}
            surah={surah}
            first={item?.first ?? aayah}
            last={item?.last ?? aayah}
          />

          <label>
            Reciter (optional)
            <input
              className={field}
              name="reciter"
              defaultValue={item?.reciter}
            />
          </label>

          <label>
            YouTube start in seconds (optional)
            <input
              className={field}
              name="start"
              inputMode="numeric"
              defaultValue={item?.start}
            />
          </label>

          {!preview && (
            <button className={action} type="submit">
              Preview
            </button>
          )}
        </form>

        {preview && (
          <div className="mt-3 grid gap-3 rounded-2xl bg-white p-4">
            <strong role="status" className="wrap-anywhere">
              {chapter?.name} · {preview.surah}:{preview.first}–{preview.last} ·{' '}
              {preview.reciter || new URL(preview.url).hostname}{' '}
              {preview.start && `· ${preview.start}s`}
            </strong>

            <div className="text-sm">{storageNote}</div>

            {recovery ? (
              <span>{recovery}</span>
            ) : (
              <button
                type="button"
                disabled={busy}
                className={action}
                onClick={verify}
              >
                Check recovery
              </button>
            )}

            <button
              type="button"
              className={action}
              disabled={!recovery || busy}
              onClick={save}
            >
              Save link
            </button>
          </div>
        )}

        {error && <p role="alert">{error}</p>}
      </DialogContent>
    </DialogRoot>
  )
}
