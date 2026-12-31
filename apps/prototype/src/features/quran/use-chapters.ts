import { useEffect, useState } from 'react'
import { type Chapter, getChapters } from './quran-api'
import { getReaderErrorMessage } from './reader-error'
import { ChapterFailure } from './chapter-failure'

type ChaptersState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'error'
      readonly message: string
      readonly diagnostic?: ChapterFailure['diagnostic']
    }
  | { readonly status: 'ready'; readonly chapters: [Chapter, ...Chapter[]] }

export function useChapters() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<
    ChaptersState & { readonly attempt: number }
  >({ attempt, status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    setState({ attempt, status: 'loading' })
    getChapters(controller.signal)
      .then((chapters) => {
        if (!controller.signal.aborted)
          setState({ attempt, status: 'ready', chapters })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({
            attempt,
            status: 'error',
            message: getReaderErrorMessage(error),
            diagnostic:
              error instanceof ChapterFailure ? error.diagnostic : undefined,
          })
      })
    return () => controller.abort()
  }, [attempt])
  const current: ChaptersState =
    state.attempt === attempt ? state : { status: 'loading' }
  return { state: current, retry: () => setAttempt((value) => value + 1) }
}
