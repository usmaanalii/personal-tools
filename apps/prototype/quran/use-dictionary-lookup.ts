import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'

type LookupStatus = 'idle' | 'loading' | 'failed' | 'ready'

export function getDictionaryPreview(text: string) {
  return text.length > 320 ? `${text.slice(0, 320)}…` : text
}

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
  const retryButton = useRef<HTMLButtonElement>(null)
  const focusRetry = useRef(false)

  useLayoutEffect(() => {
    if (status !== 'failed' || !focusRetry.current) return

    focusRetry.current = false
    retryButton.current?.focus()
  }, [status])

  const load = useCallback(
    async (trigger?: HTMLButtonElement) => {
      if (pending.current) return

      const controller = new AbortController()
      pending.current = controller
      setStatus('loading')

      function fail() {
        focusRetry.current = trigger === document.activeElement
        setStatus('failed')
      }

      try {
        const value = await read(word, controller.signal, Boolean(trigger))
        if (controller.signal.aborted) return

        const complete = isComplete?.(value) ?? true
        setResult(value)

        if (!complete) return fail()

        setStatus('ready')

        if (trigger === document.activeElement) section.current?.focus()
      } catch {
        if (!controller.signal.aborted) fail()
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

  return { result, status, section, retryButton, load }
}
