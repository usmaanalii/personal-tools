import { useEffect, useRef, useState } from 'react'
import {
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  Icon,
} from '@scratch-pages/ui'
import { jumpToMarker, playRecording, skip } from './playback'
import type { samples } from './samples'
import { getPlaybackAudio, type Original } from './memos'

type Sample = (typeof samples)[number]

export function usePlayer(originals: readonly Original[]) {
  const audio = useRef<HTMLAudioElement>(null)
  const [active, setRecording] = useState<Sample | Original>()
  const recording =
    active && 'memo' in active
      ? originals.find((item) => item.memo.id === active.memo.id)
      : active
  const objectUrl = useRef<string>(undefined)

  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    },
    [],
  )
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)

  function unavailable(error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') return

    setPlaying(false)
    setFailed(true)
  }

  function start(sample: Sample | Original) {
    const media = audio.current

    if (!media) return

    setRecording(sample)
    setPosition(0)
    setDuration(0)
    setFailed(false)
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)

    const url =
      'file' in sample
        ? URL.createObjectURL(getPlaybackAudio(sample.file, sample.cleanup))
        : sample.url
    objectUrl.current = 'file' in sample ? url : undefined
    void playRecording(media, { url }).catch(unavailable)
  }

  function toggle() {
    const media = audio.current

    if (!media) return
    if (playing) return media.pause()

    void media.play().catch(unavailable)
  }

  return {
    stop() {
      audio.current?.pause()
      setRecording(undefined)
    },
    audio,
    recording,
    playing,
    position,
    duration,
    setPlaying,
    setPosition,
    setDuration,
    start,
    toggle,
    failed,
    unavailable,
  }
}

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

const control =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-full border-0 bg-transparent font-[family-name:inherit] text-base font-semibold text-inherit'

export function Player({
  player,
}: {
  readonly player: ReturnType<typeof usePlayer>
}) {
  const { audio, recording, playing, duration, position, toggle } = player
  const media = audio.current
  const toggleButton = (
    <button
      type="button"
      aria-label={playing ? 'Pause' : 'Resume'}
      onClick={toggle}
      className={`${control} bg-white/15`}
    >
      <Icon name={playing ? 'pause' : 'play'} />
    </button>
  )

  return (
    <>
      {/* biome-ignore lint/a11y/useMediaCaption: Local originals have manual passage references and no transcript. */}
      <audio
        ref={audio}
        aria-label={
          recording && 'file' in recording ? 'Recording audio' : 'Sample audio'
        }
        onError={player.unavailable}
        onPlay={() => player.setPlaying(true)}
        onPause={() => player.setPlaying(false)}
        onEnded={() => player.setPlaying(false)}
        onDurationChange={(event) => {
          const seconds = event.currentTarget.duration

          player.setDuration(Number.isFinite(seconds) ? seconds : 0)
        }}
        onTimeUpdate={(event) =>
          player.setPosition(event.currentTarget.currentTime)
        }
      />

      {recording && player.failed && (
        <div className="fixed inset-x-2 bottom-3 mx-auto flex max-w-lg items-center justify-between gap-2 rounded-2xl bg-[#46204f] p-3 text-white">
          <span role="alert">Recording unavailable · {recording.source}</span>

          <button
            type="button"
            className={control}
            onClick={() => player.start(recording)}
          >
            Retry
          </button>
        </div>
      )}

      {recording && media && !player.failed && (
        <DialogRoot>
          <div className="fixed inset-x-2 bottom-3 z-10 mx-auto flex max-w-lg items-center gap-2 rounded-2xl bg-[#46204f] p-2 text-white shadow-lg">
            {toggleButton}

            <DialogTrigger
              className={`${control} min-w-0 flex-1 flex-wrap justify-between! px-2`}
            >
              <span className="min-w-0 truncate" dir="auto">
                <span className="sr-only">Open player for </span>

                {recording.source}
              </span>

              <span className="text-sm tabular-nums">
                {clock(position)} / {clock(duration)}
              </span>

              <span className="-rotate-90">
                <Icon name="next" />
              </span>
            </DialogTrigger>
          </div>

          <DialogContent
            overlayClassName="bg-[#28152e]/40!"
            className="top-auto! bottom-0! w-full! max-w-xl rounded-t-3xl! rounded-b-none! border-0 bg-[#f7edfa]! p-5 text-center text-[#36173f]! **:box-border"
          >
            <DialogClose aria-label="Collapse player" className={control}>
              <span className="rotate-90">
                <Icon name="next" />
              </span>
            </DialogClose>

            <DialogTitle className="m-0 wrap-anywhere text-2xl" dir="auto">
              {recording.source}
            </DialogTitle>

            <p className="mt-1 text-sm">
              {'file' in recording ? 'Voice Memo' : 'Synthetic tones'} ·{' '}
              {'cleanup' in recording && recording.cleanup
                ? 'Edited'
                : 'Full recording'}
            </p>

            <div className="flex items-center justify-center gap-5">
              <button
                type="button"
                className={control}
                disabled={!duration}
                aria-label="Back 15 seconds"
                onClick={() => skip(media, 'back')}
              >
                <Icon name="reset" />
                15
              </button>

              <div className="grid size-16 place-items-center rounded-full bg-[#502256] text-white">
                {toggleButton}
              </div>

              <button
                type="button"
                className={control}
                disabled={!duration}
                aria-label="Forward 15 seconds"
                onClick={() => skip(media, 'forward')}
              >
                15
                <span className="-scale-x-100">
                  <Icon name="reset" />
                </span>
              </button>
            </div>

            <div className="my-4 flex items-center gap-2 text-sm tabular-nums">
              {clock(position)}

              <input
                type="range"
                aria-label="Seek"
                aria-valuetext={clock(position)}
                min="0"
                max={duration}
                step="0.1"
                disabled={!duration}
                value={position}
                className="h-11 min-w-0 flex-1 accent-[#502256]"
                onChange={(event) => {
                  media.currentTime = event.currentTarget.valueAsNumber
                  player.setPosition(media.currentTime)
                }}
              />

              {clock(duration)}
            </div>

            {recording.markers.map((marker) => (
              <button
                type="button"
                key={'label' in marker ? marker.key : marker.seconds}
                className={`${control} w-full justify-between!`}
                disabled={!duration}
                onClick={() =>
                  void jumpToMarker(media, marker).catch(player.unavailable)
                }
              >
                <span>
                  Jump to{' '}
                  {'label' in marker ? marker.label : `2:${marker.aayah}`}
                </span>

                <span>{clock(marker.seconds)}</span>
              </button>
            ))}

            {!recording.markers.length && (
              <p>No passage marker. Use the seek bar.</p>
            )}
          </DialogContent>
        </DialogRoot>
      )}
    </>
  )
}
