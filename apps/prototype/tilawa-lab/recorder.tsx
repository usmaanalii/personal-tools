import { useEffect, useRef, useState } from 'react'
import { getDuration } from './takes'
import { prepareMicrophone } from '@tilawa/core/web'
import type { Tilawa } from '@tilawa/core'
import {
  getObservation,
  type Plan,
  type Progress,
  getProgress,
  initialProgress,
} from '../src/features/recitation/recall'
import type { Dispatch, SetStateAction } from 'react'
import { Icon } from '@scratch-pages/ui'

function release(stream: MediaStream) {
  stream.getTracks().forEach((track) => {
    track.stop()
  })
}

function Waveform({ stream }: { readonly stream: MediaStream }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    const context = new AudioContext()
    const source = context.createMediaStreamSource(stream)
    const analyser = context.createAnalyser()
    source.connect(analyser)
    const samples = new Uint8Array(analyser.fftSize)
    const brush = canvas.current?.getContext('2d')
    const start = performance.now()
    const levels = Array.from({ length: 64 }, () => 0)

    const timer = window.setInterval(() => {
      setElapsed((performance.now() - start) / 1000)
      analyser.getByteTimeDomainData(samples)
      levels.shift()
      levels.push(Math.max(...samples) - Math.min(...samples))

      if (!brush) return

      brush.fillStyle = '#14532d'
      brush.clearRect(0, 0, 640, 128)
      levels.forEach((level, i) => {
        const height = Math.min(126, level + 4)

        brush.fillRect(i * 10, 64 - height / 2, 5, height)
      })
    }, 80)

    return () => {
      window.clearInterval(timer)
      source.disconnect()
      void context.close()
    }
  }, [stream])

  return (
    <div className="flex items-center justify-center gap-4">
      <strong className="flex items-center font-serif text-2xl tabular-nums">
        <span aria-hidden="true" className="mr-2 text-lg text-red-700">
          ●
        </span>

        {getDuration(elapsed)}
      </strong>

      <canvas ref={canvas} width="640" height="128" className="w-1/2" />
    </div>
  )
}

export function Recorder({
  engine,
  plan,
  progress,
  setProgress,
  finish,
  active,
}: {
  readonly engine: Tilawa
  readonly plan: Plan | null
  readonly progress: Progress
  readonly setProgress: Dispatch<SetStateAction<Progress>>
  readonly finish: (audio: Blob, duration: number) => void
  readonly active: (value: boolean) => void
}) {
  const [recorder, setRecorder] = useState<MediaRecorder>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(false)
  const [lost, setLost] = useState(false)
  const endTracking = useRef<() => void>(() => {})

  useEffect(() => {
    mounted.current = true

    return () => {
      mounted.current = false
      endTracking.current()
    }
  }, [])

  useEffect(
    () => () => {
      if (recorder) release(recorder.stream)
    },
    [recorder],
  )

  function capture(stream: MediaStream) {
    if (!mounted.current) return release(stream)

    try {
      const recording = new MediaRecorder(stream)
      const startTime = performance.now()
      const chunks: Blob[] = []
      recording.ondataavailable = (event) => chunks.push(event.data)
      recording.onerror = () =>
        setError('Recording failed. Check your microphone and try again.')
      recording.onstop = () => {
        endTracking.current()
        release(stream)

        if (!mounted.current) return

        setRecorder(undefined)
        active(false)
        finish(
          new Blob(chunks, { type: recording.mimeType }),
          (performance.now() - startTime) / 1000,
        )
      }
      recording.start()
      setRecorder(recording)
    } catch (reason) {
      release(stream)
      throw reason
    }
  }

  async function startFollowing(selected: Plan) {
    const session = selected.passage
      ? engine.startMemorization(selected.passage)
      : engine.startFreeRecitation()
    const prepared = prepareMicrophone()
    const unsubscribe = session.subscribe((event) => {
      if (event.type !== 'position') return

      const word = getObservation(event)
      setLost(event.state === 'lost' || event.state === 'ambiguous')
      setProgress((previous) => getProgress(selected, previous, word))
    })

    endTracking.current = () => {
      endTracking.current = () => {}
      unsubscribe()
      session.dispose()
      prepared.release()
    }

    const stream = await prepared.stream

    if (!mounted.current) return

    await engine.listen(session, {
      prepared,
      onError: () => {
        if (!mounted.current || session.state === 'disposed') return

        setProgress((previous) => getProgress(selected, previous, undefined))
        setError('Live tracking stopped. Finish to save your recording.')
      },
    })

    // Tilawa stops its tracks if inference fails. Keep the recording alive.
    capture(stream.clone())
  }

  async function start() {
    setPending(true)
    active(true)
    setError('')
    setProgress(initialProgress)
    setLost(false)

    try {
      if (plan) return await startFollowing(plan)

      capture(await navigator.mediaDevices.getUserMedia({ audio: true }))
    } catch {
      endTracking.current()
      active(false)
      setError(
        'Microphone unavailable. Allow microphone access or import an audio file.',
      )
    } finally {
      setPending(false)
    }
  }

  const following = progress.current?.split(':').slice(0, 2).join(':')

  return (
    <>
      {error && <p role="alert">{error}</p>}

      {recorder && !plan && <Waveform stream={recorder.stream} />}

      <div className="flex items-center gap-2">
        {recorder && plan && (
          <>
            <div
              className="flex flex-1 items-center gap-2 text-sm"
              role="status"
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-green-700"
              />

              {lost ? 'Finding place…' : 'Listening'}

              {following && (
                <span className="sr-only">Following {following}</span>
              )}
            </div>

            <button
              type="button"
              className="flex items-center justify-center gap-2 border border-ui-border bg-transparent px-4 text-base text-inherit"
              disabled={progress.through + 1 >= plan.words.length}
              onClick={() =>
                setProgress((previous) => getProgress(plan, previous, 'hint'))
              }
            >
              <Icon name="read" />
              Hint
            </button>
          </>
        )}

        <button
          type="button"
          className="grow border-0 bg-green-900 px-4 py-3 text-base text-white hover:bg-green-950"
          disabled={pending}
          onClick={recorder ? () => recorder.stop() : start}
        >
          {recorder ? 'Finish' : 'Start reciting'}
        </button>
      </div>
    </>
  )
}
