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

function formatTrimTime(seconds: number) {
  const milliseconds = Math.round(seconds * 1000)
  const whole = clock(Math.floor(milliseconds / 1000)).padStart(5, '0')
  const fraction = String(milliseconds % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '')

  return fraction ? `${whole}.${fraction}` : whole
}

function parseTrimTime(value: string) {
  const parts = /^(\d+):([0-5]\d(?:\.\d{1,3})?)$/.exec(value)

  if (!parts) return Number.NaN

  return Number(parts[1]) * 60 + Number(parts[2])
}

const minimumDragGap = 0.01
const handle =
  'pointer-events-none absolute inset-y-0 m-0 h-11 w-[calc(100%-2.75rem)] touch-none appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-11 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-xl [&::-webkit-slider-thumb]:bg-[#502256] [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-11 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-xl [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[#502256]'

function TrimHandles({
  duration,
  start,
  end,
  onStart,
  onEnd,
}: {
  readonly duration: number
  readonly start: number
  readonly end: number
  readonly onStart: (value: string) => void
  readonly onEnd: (value: string) => void
}) {
  const left = `${(100 * start) / duration}%`
  const right = `${(100 * (duration - end)) / duration}%`
  const grip =
    'absolute top-1/2 flex h-5 w-3 -translate-y-1/2 justify-center border-x-2 border-solid border-y-0 border-white after:w-0.5 after:bg-white'

  function moveStart(position: number) {
    const value = Math.max(0, Math.min(end - minimumDragGap, position))

    onStart(formatTrimTime(value))
  }

  function moveEnd(position: number) {
    const value = Math.min(duration, Math.max(start + minimumDragGap, position))

    onEnd(formatTrimTime(value))
  }

  return (
    <div className="relative flex h-11 items-center">
      <div className="absolute inset-x-0 h-2 rounded-full bg-[#502256]/15" />

      <div className="absolute inset-x-11 h-2">
        <div
          className="absolute inset-y-0 bg-[#502256]"
          style={{ left, right }}
        />
      </div>

      <input
        type="range"
        aria-label="Trim start"
        aria-valuetext={formatTrimTime(start)}
        className={`${handle} left-0`}
        min={0}
        max={duration}
        step="any"
        value={start}
        onChange={(event) => moveStart(event.target.valueAsNumber)}
      />

      <input
        type="range"
        aria-label="Trim end"
        aria-valuetext={formatTrimTime(end)}
        className={`${handle} right-0`}
        min={0}
        max={duration}
        step="any"
        value={end}
        onChange={(event) => moveEnd(event.target.valueAsNumber)}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-11 inset-y-0"
      >
        <span className={`${grip} -ml-7`} style={{ left }} />

        <span className={`${grip} -mr-7`} style={{ right }} />
      </div>
    </div>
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
  const [start, setStart] = useState(
    formatTrimTime(original.cleanup?.start ?? 0),
  )
  const [end, setEnd] = useState(
    original.cleanup ? formatTrimTime(original.cleanup.end) : '',
  )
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
  const limit = formatTrimTime(duration)
  const trim = {
    start: parseTrimTime(start),
    end: end === limit ? duration : parseTrimTime(end),
  }
  const valid = trim.start < trim.end && trim.end <= duration

  function changeStart(value: string) {
    resetPreview()
    setStart(value)
  }

  function changeEnd(value: string) {
    resetPreview()
    setEnd(value)
  }

  const edges = [
    { name: 'Start', value: start, change: changeStart, placeholder: '00:00' },
    { name: 'End', value: end, change: changeEnd, placeholder: limit },
  ]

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
        (await renderCleanup(original.file, { ...trim, reduceNoise }))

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
          setEnd((value) => value || formatTrimTime(length))
        }}
        onError={() => {
          resetPreview()
          setError('Preview unavailable. Check the original recording.')
        }}
      />

      {duration > 0 && (
        <TrimHandles
          duration={duration}
          start={valid ? trim.start : 0}
          end={valid ? trim.end : duration}
          onStart={changeStart}
          onEnd={changeEnd}
        />
      )}

      <div className="grid grid-cols-2 gap-3">
        {edges.map(({ name, value, change, placeholder }) => (
          <div key={name} className="grid min-w-0">
            <label className="min-w-0">
              {name} (mm:ss)
              <input
                className={field}
                placeholder={placeholder}
                value={value}
                onChange={(event) => change(event.target.value)}
              />
            </label>

            <button
              type="button"
              className={secondary}
              aria-label={`Use current time for ${name.toLowerCase()}`}
              disabled={!duration}
              onClick={() => {
                if (!audio.current) return

                const position = (clip?.start ?? 0) + audio.current.currentTime

                change(formatTrimTime(position))
              }}
            >
              Use current time
            </button>
          </div>
        ))}
      </div>

      {duration > 0 && !valid && (
        <span role="alert">
          Use mm:ss, like 00:12.5. Start must be before End and both must be
          between 00:00 and {limit}.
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
