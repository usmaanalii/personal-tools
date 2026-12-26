import { useCallback, useEffect, useRef, useState } from 'react'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'

type LookupStatus = 'idle' | 'loading' | 'failed' | 'ready'

export type DictionaryReader<Result> = (
  word: QuranWord,
  signal: AbortSignal,
  advance: boolean,
) => Promise<Result>

export function dictionaryPanelKey(word: QuranWord) {
  return `${occurrenceKey(word)}:${JSON.stringify(word.grammar)}`
}

export function useDictionaryLookup<Result>({
  word,
  read,
  initialStatus,
  isComplete,
}: {
  readonly word: QuranWord
  readonly read: DictionaryReader<Result>
  readonly initialStatus: 'idle' | 'loading'
  readonly isComplete?: (result: Result) => boolean
}) {
  const [status, setStatus] = useState<LookupStatus>(initialStatus)
  const [result, setResult] = useState<Result | null>(null)
  const pending = useRef<AbortController | null>(null)
  const section = useRef<HTMLElement>(null)

  const load = useCallback(
    async (trigger?: HTMLButtonElement) => {
      if (pending.current) return

      const controller = new AbortController()
      pending.current = controller
      setStatus('loading')

      try {
        const value = await read(word, controller.signal, Boolean(trigger))
        if (controller.signal.aborted) return

        const complete = isComplete?.(value) ?? true
        setResult(value)
        setStatus(complete ? 'ready' : 'failed')

        if (trigger === document.activeElement && complete)
          section.current?.focus()
      } catch {
        if (!controller.signal.aborted) setStatus('failed')
      } finally {
        if (pending.current === controller) pending.current = null
      }
    },
    [word, read, isComplete],
  )

  useEffect(() => {
    void load()

    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [load])

  return { result, status, section, load }
}
