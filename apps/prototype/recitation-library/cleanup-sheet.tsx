import { useEffect, useRef, useState } from 'react'
import {
  DialogRoot,
  DialogTitle,
  DialogContent,
  DialogClose,
  DialogTrigger,
} from '@scratch-pages/ui'
import { action, field } from './link-sheet'
import {
  getPlaybackAudio,
  getPlaybackTime,
  getPassageLabel,
  RecordingChanged,
  saveMemo,
  type Cleanup,
  type Original,
} from './memos'
import { renderCleanup } from './cleanup'
import { clock } from './player'

type Props = {
  readonly original: Original
  readonly onSave: (recording: Original) => void
  readonly onOpen: () => void
}

const secondary =
  'min-h-11 border-0 bg-transparent text-base text-inherit underline'

export function CleanupSheet({ original, onOpen, onSave }: Props) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  return (
    <DialogRoot
      open={open}
      onOpenChange={(next) => {
        if (saving) return
        if (next) onOpen()

        setOpen(next)
      }}
    >
      <DialogTrigger className={secondary}>
        {original.cleanup ? 'Edit cleanup' : 'Clean up audio'}
      </DialogTrigger>

      <DialogContent
        overlayClassName="bg-[#28152e]/40!"
        className="top-auto! bottom-0! max-h-[90dvh] w-full! max-w-xl overflow-y-auto rounded-t-3xl! rounded-b-none! border-0 bg-[#f7edfa]! p-5 text-[#36173f]! **:box-border"
      >
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="m-0 text-2xl">Clean up audio</DialogTitle>

          <DialogClose className={secondary} disabled={saving}>
            Cancel
          </DialogClose>
        </div>

        {open && (
          <Editor
            original={original}
            saving={saving}
            onCommit={async (cleanup) => {
              setSaving(true)

              try {
                onSave(
                  await saveMemo(
                    original.memo,
                    original.file,
                    original,
                    cleanup,
                  ),
                )
                setOpen(false)
              } finally {
                setSaving(false)
              }
            }}
          />
        )}
      </DialogContent>
    </DialogRoot>
  )
}

function Editor({
  original,
  saving,
  onCommit,
}: {
  readonly original: Original
  readonly saving: boolean
  readonly onCommit: (cleanup?: Cleanup) => Promise<void>
}) {
  const [start, setStart] = useState(String(original.cleanup?.start ?? 0))
  const [end, setEnd] = useState(original.cleanup?.end.toString() ?? '')
  const [duration, setDuration] = useState(0)
  const [reduceNoise, setReduceNoise] = useState(
    original.cleanup?.reduceNoise ?? false,
  )
  const [preview, setPreview] = useState<Cleanup>()
  const [edited, setEdited] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  const clip = edited ? preview : undefined

  useEffect(() => {
    const media = audio.current

    if (!media) return

    const url = URL.createObjectURL(getPlaybackAudio(original.file, clip))
    media.src = url

    return () => URL.revokeObjectURL(url)
  }, [clip, original.file])

  function resetPreview() {
    setPreview(undefined)
    setEdited(false)
    setReviewed(false)
    setError('')
  }

  async function compare() {
    setError('')
    setBusy(true)

    try {
      const result =
        preview ??
        (await renderCleanup(original.file, {
          start: Number(start),
          end: Number(end),
          reduceNoise,
        }))

      setPreview(result)
      setEdited(true)
    } catch {
      setError(
        'Could not prepare the edit. Play the original or try a shorter clip.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function commit(cleanup?: Cleanup) {
    try {
      await onCommit(cleanup)
    } catch (reason) {
      if (reason instanceof RecordingChanged) return setError(reason.message)

      setError(
        'Could not save. Check free space and retry. Your recording is unchanged.',
      )
    }
  }

  const valid =
    start !== '' &&
    Number(start) >= 0 &&
    Number(start) < Number(end) &&
    Number(end) <= duration
  const trim = { start: Number(start), end: Number(end) }
  const mode =
    'min-h-11 rounded-xl border-0 bg-transparent px-2 text-base text-inherit aria-pressed:bg-[#502256] aria-pressed:text-white'

  return (
    <fieldset
      disabled={saving || busy}
      className="m-0 grid min-w-0 gap-3 border-0 p-0"
    >
      <div className="grid grid-cols-2 rounded-xl bg-[#502256]/10 p-1">
        <button
          className={mode}
          type="button"
          aria-pressed={!edited}
          onClick={() => setEdited(false)}
        >
          Original
        </button>

        <button
          className={mode}
          type="button"
          aria-pressed={edited}
          disabled={!valid}
          onClick={compare}
        >
          Edited preview
        </button>
      </div>

      {/* biome-ignore lint/a11y/useMediaCaption: Imported audio has manual references and no transcript. */}
      <audio
        ref={audio}
        controls
        preload="metadata"
        className="w-full"
        aria-label={edited ? 'Edited audio' : 'Original audio'}
        onLoadedMetadata={(event) => {
          const length = event.currentTarget.duration

          if (edited || duration || !Number.isFinite(length)) return

          setDuration(length)
          setEnd((value) => value || String(length))
        }}
        onError={() => {
          resetPreview()
          setError('Preview unavailable. Check the original recording.')
        }}
      />

      <div className="grid grid-cols-2 gap-3" onChange={resetPreview}>
        <label className="min-w-0">
          Start (seconds)
          <input
            className={field}
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>

        <label className="min-w-0">
          End (seconds)
          <input
            className={field}
            type="number"
            inputMode="decimal"
            step="any"
            max={duration}
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
      </div>

      {duration > 0 && !valid && (
        <span role="alert">
          Keep a start before the end, between 0 and {duration} seconds.
        </span>
      )}

      <label className="flex min-h-11 items-center gap-3">
        <input
          className="size-5 shrink-0 accent-[#502256]"
          type="checkbox"
          checked={reduceNoise}
          onChange={(event) => {
            resetPreview()
            setReduceNoise(event.target.checked)
          }}
        />
        Reduce low background rumble
      </label>

      <span>
        Compare the opening takbeer and the final words. Listen for clipped
        syllables or changes to held notes.
      </span>

      <div role="status">
        {valid &&
          original.passages.map((range) => {
            if (
              range.seconds === undefined ||
              getPlaybackTime(range.seconds, trim) !== undefined
            )
              return null

            return (
              <div className="font-semibold" key={range.key}>
                {getPassageLabel(range)} · {clock(range.seconds)} · Outside
                trim. Adjust the cut or use Edit recording.
              </div>
            )
          })}

        {busy && 'Preparing preview…'}
      </div>

      {preview && (
        <label className="flex min-h-11 items-center gap-3">
          <input
            className="size-5 shrink-0 accent-[#502256]"
            type="checkbox"
            checked={reviewed}
            onChange={(event) => setReviewed(event.target.checked)}
          />
          I reviewed the opening and ending
        </label>
      )}

      {error && <span role="alert">{error}</span>}

      <button
        type="button"
        className={action}
        disabled={!preview || !reviewed}
        onClick={() => commit(preview)}
      >
        Keep edit
      </button>

      {original.cleanup && (
        <button type="button" className={secondary} onClick={() => commit()}>
          Restore original
        </button>
      )}
    </fieldset>
  )
}
