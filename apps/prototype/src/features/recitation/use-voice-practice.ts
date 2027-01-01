import { useEffect, useRef, useState } from 'react'
import type { MemorizationRange } from '@tilawa/core'
import type { prepareVoicePractice } from './voice-practice'
import type { ReadingPosition } from './reading-position'
import type { Plan } from './recall'
import { getHint, initialProgress } from './repetitions'

export function useVoicePractice(
  range: MemorizationRange,
  words: Plan['words'],
) {
  const [progress, setProgress] = useState<ReadingPosition>(initialProgress)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [listen, setListen] =
    useState<Awaited<ReturnType<typeof prepareVoicePractice>>>()
  const preparation = useRef<AbortController | null>(null)
  const round = useRef<AbortController | null>(null)
  const microphone = useRef<((enabled: boolean) => void) | undefined>(undefined)

  useEffect(
    () => () => {
      round.current?.abort()
      preparation.current?.abort()
    },
    [],
  )

  async function prepare() {
    const controller = new AbortController()
    preparation.current = controller
    setStatus('Preparing…')
    setError('')

    try {
      const { prepareVoicePractice } = await import('./voice-practice')

      if (controller.signal.aborted) return

      const start = await prepareVoicePractice(setStatus, controller.signal)
      setListen(() => start)
    } catch {
      setError('Voice tracking unavailable. Retry or practise manually.')
    } finally {
      setStatus('')
    }
  }

  function stop() {
    round.current?.abort()
    microphone.current = undefined
    setStatus('')
    setError('')
  }

  async function start() {
    stop()
    setProgress(initialProgress)

    if (!listen) return

    const controller = new AbortController()
    round.current = controller
    setStatus('Starting microphone…')

    function failed(reason?: unknown) {
      if (controller.signal.aborted) return

      controller.abort()
      microphone.current = undefined
      setStatus('')
      setListen(undefined)
      const denied =
        reason instanceof DOMException && reason.name === 'NotAllowedError'

      setError(
        denied
          ? 'Microphone access denied. Continue manually.'
          : 'Voice tracking stopped. Continue manually.',
      )
    }

    try {
      const enable = await listen(
        range,
        words,
        controller.signal,
        setProgress,
        failed,
      )

      if (controller.signal.aborted) return

      microphone.current = enable
      setStatus('Listening')
    } catch (reason) {
      failed(reason)
    }
  }

  function togglePause() {
    const resume = status === 'Paused'
    microphone.current?.(resume)
    setStatus(resume ? 'Listening' : 'Paused')
  }

  function hint(index: number) {
    const { recovery, ...confirmed } = progress

    setProgress(getHint(words, confirmed, index))
  }

  return {
    progress,
    status,
    error,
    ready: !!listen,
    prepare,
    stop,
    start,
    togglePause,
    hint,
  }
}
