import { useEffect, useRef, useState } from 'react'
import { getDuration } from './takes'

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
    <div className="grid justify-items-center gap-4">
      <strong className="font-serif text-5xl tabular-nums">
        <span aria-hidden="true" className="mr-2 text-lg text-red-700">
          ●
        </span>

        {getDuration(elapsed)}
      </strong>

      <canvas ref={canvas} width="640" height="128" className="w-full" />
    </div>
  )
}

export function Recorder({
  finish,
  active,
}: {
  readonly finish: (audio: Blob) => void
  readonly active: (value: boolean) => void
}) {
  const [recorder, setRecorder] = useState<MediaRecorder>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true

    return () => {
      mounted.current = false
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

  async function start() {
    setPending(true)
    active(true)
    setError('')

    try {
      capture(await navigator.mediaDevices.getUserMedia({ audio: true }))
    } catch {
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
