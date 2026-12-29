import { useCallback, useEffect, useRef, useState } from 'react'
import { readMemoDetails } from './memo-details'
import {
  DialogRoot,
  DialogContent,
  DialogTrigger,
  DialogClose,
  DialogTitle,
  Icon,
} from '@scratch-pages/ui'
import type { Chapter } from '@prototype/src/features/quran/quran-api'
import { action, field, PassageFields } from './link-sheet'
import {
  getMemoId,
  getMemoSchema,
  getPassageLabel,
  saveMemo,
  restoreMemo,
  RecordingChanged,
  type Original,
} from './memos'
import { clock } from './player'

type Props = {
  readonly chapters: readonly Chapter[]
  readonly surah: number
  readonly aayah: number
  readonly onSave: (original: Original) => void
  readonly original?: Original
}

export function MemoSheet(props: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const title = props.original ? 'Edit recording' : 'Add a recording'

  return (
    <DialogRoot
      open={open}
      onOpenChange={(value) => {
        if (!busy) setOpen(value)
      }}
    >
      <DialogTrigger
        className={
          props.original
            ? 'min-h-11 border-0 bg-transparent text-base text-inherit underline'
            : `${action} inline-flex items-center justify-center gap-1.5 max-sm:px-3`
        }
      >
        {!props.original && <Icon name="add" />}

        {title}
      </DialogTrigger>

      <DialogContent
        overlayClassName="bg-[#28152e]/40!"
        className="top-auto! bottom-0! w-full! max-w-xl rounded-t-3xl! rounded-b-none! border-0 bg-[#f7edfa]! p-5 text-[#36173f]! **:box-border"
      >
        <div className="flex items-center justify-between">
          <DialogTitle className="m-0 text-2xl">{title}</DialogTitle>

          <DialogClose
            disabled={busy}
            className="min-h-11 border-0 bg-transparent text-base text-inherit"
          >
            Cancel
          </DialogClose>
        </div>

        <MemoForm
          {...props}
          busy={busy}
          setBusy={setBusy}
          onSave={(original) => {
            props.onSave(original)
            setOpen(false)
          }}
        />
      </DialogContent>
    </DialogRoot>
  )
}

function MemoForm({
  chapters,
  surah,
  aayah,
  onSave,
  busy,
  setBusy,
  original,
}: Props & {
  readonly busy: boolean
  readonly setBusy: (value: boolean) => void
}) {
  const [file, setFile] = useState(original?.file)
  const [date, setDate] = useState(original?.memo.date)
  const [place, setPlace] = useState(original?.memo.place)
  const [reciter, setReciter] = useState(original?.memo.reciter ?? '')
  const [duration, setDuration] = useState(0)
  const [passages, setPassages] = useState<Original['passages']>(
    original?.passages ?? [],
  )
  const [error, setError] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  const startInput = useRef<HTMLInputElement>(null)
  const focusNext = useRef(false)
  const [editing, setEditing] = useState<number>()
  const editingRange = !passages.length || editing !== undefined
  const current = editing === undefined ? undefined : passages[editing]
  const focusEditor = useCallback((node: HTMLElement | null) => {
    if (!node || !focusNext.current) return

    node.focus()
    focusNext.current = false
  }, [])

  function edit(index?: number) {
    focusNext.current = true
    setEditing(index)
    setError('')
  }

  useEffect(() => {
    if (!file || original) return

    let active = true

    readMemoDetails(file)
      .then((details) => {
        if (!active) return

        setDate((value) => value ?? details.date)
        setPlace((value) => value ?? details.place)
      })
      .catch(() => {
        if (active)
          setError('Could not read recording details. Enter them by hand.')
      })

    return () => {
      active = false
    }
  }, [file, original])

  function unsupported() {
    setDuration(0)
    setError('Choose a playable M4A from Files. Nothing was saved.')
  }

  useEffect(() => {
    const player = audio.current

    if (!file || !player) return

    const url = URL.createObjectURL(file)
    player.src = url

    return () => URL.revokeObjectURL(url)
  }, [file])

  async function restore(backup: File) {
    if (!file || !duration) return

    setBusy(true)

    try {
      const restored = await restoreMemo(
        chapters,
        file,
        duration,
        await backup.text(),
      )
      setPassages(restored.passages)
      setDate(restored.memo.date)
      setPlace(restored.memo.place)
      setReciter(restored.memo.reciter)
      setError('')
    } catch {
      setError(
        'Restore failed. Check the backup and choose its original M4A. Nothing was saved.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!file || busy || !duration) return

    setBusy(true)

    try {
      const memo = getMemoSchema(chapters, duration).parse({
        version: 1,
        id: original?.memo.id ?? (await getMemoId(file)),
        date: date ?? '',
        place: place ?? '',
        reciter,
        passages,
      })

      onSave(await saveMemo(memo, file, original, original?.cleanup))
    } catch (reason) {
      if (
        reason instanceof DOMException &&
        reason.name === 'QuotaExceededError'
      )
        return setError(
          'Not enough space. Your draft is here. Free up space and try again.',
        )

      if (reason instanceof RecordingChanged) return setError(reason.message)

      if (reason instanceof Error && reason.message.startsWith('Already saved'))
        return setError(reason.message)

      setError(
        'Save interrupted. Your draft is here. Try again or reopen Recordings to check what was saved.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset disabled={busy} className="m-0 grid min-w-0 gap-3 border-0 p-0">
      <span role="status">
        {surah}:{aayah} · Keep the original in Voice Memos.
      </span>

      {!original && (
        <label>
          From Files
          <input
            className={field}
            disabled={!!duration}
            type="file"
            accept=".m4a,audio/mp4,audio/x-m4a"
            onChange={(event) => {
              const selected = event.target.files?.[0]

              if (!selected) return
              if (!/\.m4a$/i.test(selected.name) || !selected.size)
                return unsupported()

              setDuration(0)
              setDate(undefined)
              setPlace(undefined)
              setError('')
              setFile(selected)
            }}
          />
        </label>
      )}

      {file && (
        <>
          {/* biome-ignore lint/a11y/useMediaCaption: Local preview before the user supplies passage references. */}
          <audio
            ref={audio}
            aria-label="Preview recording"
            preload="metadata"
            controls
            className="w-full"
            onError={unsupported}
            onLoadedMetadata={(event) => {
              const length = event.currentTarget.duration

              if (!Number.isFinite(length) || length <= 0) return unsupported()

              setDuration(length)
            }}
          />

          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0">
              Recording date
              <input
                className={field}
                type="date"
                value={date ?? ''}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>

            <label className="min-w-0">
              Place
              <input
                className={field}
                placeholder="Optional"
                value={place ?? ''}
                onChange={(event) => setPlace(event.target.value)}
              />
            </label>
          </div>

          <label>
            Reciter (optional)
            <input
              className={field}
              placeholder="Unknown reciter"
              value={reciter}
              onChange={(event) => setReciter(event.target.value)}
            />
          </label>

          {!editingRange &&
            passages.map((range, index) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3"
                key={range.key}
              >
                <strong>{getPassageLabel(range)}</strong>

                {range.seconds !== undefined && clock(range.seconds)}

                <button
                  type="button"
                  className="min-h-11 min-w-11 border-0 bg-transparent text-base text-inherit underline"
                  aria-label={`Edit passage ${index + 1}`}
                  onClick={() => edit(index)}
                >
                  Edit
                </button>

                <button
                  type="button"
                  className="min-h-11 border-0 bg-transparent text-base text-inherit underline"
                  aria-label={`Remove passage ${index + 1}`}
                  onClick={() => {
                    focusNext.current = true
                    setPassages(passages.filter((item) => item !== range))
                  }}
                >
                  Remove
                </button>
              </div>
            ))}

          {editingRange && (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                const data = new FormData(event.currentTarget)
                const start = String(data.get('start'))
                const [minutes, seconds] = start.split(':').map(Number)
                const result = getMemoSchema(
                  chapters,
                  duration,
                ).shape.passages.element.safeParse({
                  surah: Number(data.get('surah')),
                  first: Number(data.get('first')),
                  last: Number(data.get('last')),
                  seconds: start
                    ? Number(minutes) * 60 + Number(seconds)
                    : undefined,
                })

                if (!result.success)
                  return setError(
                    result.error.issues.map((issue) => issue.message).join(' '),
                  )

                const updated = {
                  ...result.data,
                  key: current?.key ?? crypto.randomUUID(),
                }
                const replaced = passages.map((item) =>
                  item === current ? updated : item,
                )

                setPassages(current ? replaced : [...passages, updated])
                edit()
              }}
            >
              <PassageFields
                chapters={chapters}
                surah={current?.surah ?? surah}
                first={current?.first ?? aayah}
                last={current?.last ?? aayah}
                focus={focusEditor}
              />

              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1">
                  Start (mm:ss)
                  <input
                    ref={startInput}
                    className={field}
                    name="start"
                    defaultValue={
                      current?.seconds === undefined
                        ? ''
                        : clock(current.seconds)
                    }
                    placeholder="Optional"
                    pattern="[0-9]+:[0-5][0-9]"
                  />
                </label>

                <button
                  className="min-h-11 border-0 bg-transparent text-base text-inherit underline"
                  type="button"
                  disabled={!duration}
                  onClick={() => {
                    if (!audio.current || !startInput.current) return

                    startInput.current.value = clock(audio.current.currentTime)
                  }}
                >
                  Use current time
                </button>
              </div>

              <button className={action} type="submit" disabled={!duration}>
                {current ? 'Update passage' : 'Add passage'}
              </button>

              {passages.length > 0 && (
                <button
                  className="min-h-11 border-0 bg-transparent text-base text-inherit underline"
                  type="button"
                  onClick={() => edit()}
                >
                  Discard passage changes
                </button>
              )}
            </form>
          )}

          {!original && !passages.length && (
            <label>
              Restore markers
              <input
                className={field}
                type="file"
                accept=".json"
                disabled={!duration}
                onChange={(event) => {
                  const backup = event.target.files?.[0]
                  event.target.value = ''

                  if (backup) void restore(backup)
                }}
              />
            </label>
          )}

          {!editingRange && (
            <>
              <button
                key={passages.length}
                ref={focusEditor}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-solid border-[#502256]/40 bg-transparent px-3 text-base text-inherit"
                type="button"
                onClick={() => edit(passages.length)}
              >
                <Icon name="add" />
                Add another passage
              </button>

              <span className="text-sm">
                Anyone using this browser profile can play this recording.
                Clearing website data can erase it. Keep a private backup.
              </span>

              <button
                className={action}
                type="button"
                disabled={!duration}
                onClick={save}
              >
                Save recording
              </button>
            </>
          )}
        </>
      )}

      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
