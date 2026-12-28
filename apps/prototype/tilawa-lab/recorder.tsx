import { useEffect, useRef, useState } from 'react'
import { getDuration } from './takes'
import { prepareMicrophone } from '@tilawa/core/web'
import type { MemorizationPassage, PositionEvent, Tilawa } from '@tilawa/core'
import { Follow } from './follow'
import { startRecitation } from './recognition'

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
  passage,
  finish,
  active,
}: {
  readonly engine: Tilawa
  readonly passage: MemorizationPassage | null
  readonly finish: (audio: Blob) => void
  readonly active: (value: boolean) => void
}) {
  const [recorder, setRecorder] = useState<MediaRecorder>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(false)
  const [position, setPosition] = useState<PositionEvent>()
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
        finish(new Blob(chunks, { type: recording.mimeType }))
      }
      recording.start()
      setRecorder(recording)
    } catch (reason) {
      release(stream)
      throw reason
    }
  }

  async function startFollowing(selected: MemorizationPassage) {
    const session = startRecitation(engine, selected)
    const prepared = prepareMicrophone()
    const unsubscribe = session.subscribe((event) => {
      if (event.type === 'position') setPosition(event)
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

        setPosition(undefined)
        setError(
          'Live tracking stopped. Finish recording to check the full take.',
        )
      },
    })

    // Tilawa stops its tracks if inference fails. Keep the recording alive.
    capture(stream.clone())
  }

  async function start() {
    setPending(true)
    active(true)
    setError('')
    setPosition(undefined)

    try {
      if (passage) return await startFollowing(passage)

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

  return (
    <>
      {error && <p role="alert">{error}</p>}

      {recorder && passage && !error && (
        <Follow passage={passage} event={position} />
      )}

      {recorder && <Waveform stream={recorder.stream} />}

      <button
        type="button"
        className="border-0 bg-green-900 px-4 py-4 text-base text-white hover:bg-green-950"
        disabled={pending}
        onClick={recorder ? () => recorder.stop() : start}
      >
        {recorder ? 'Stop recording' : 'Start recording'}
      </button>
    </>
  )
}
