import { useEffect, useRef, useState } from 'react'
import type { FindView } from './reader-find'

export function useFindHistory(
  find: boolean,
  ayah: string | undefined,
  view: string,
) {
  const [findView, setFindView] = useState<FindView | undefined>(() =>
    find ? 'browse' : undefined,
  )
  const [findDestination, setFindDestination] = useState<string>()
  const resultsButton = useRef<HTMLButtonElement>(null)
  const findCheckpoint = useRef<{
    readonly from: string
    readonly aayah: string
  } | null>(null)
  const findOpen = findView !== undefined && findView !== 'closed'
  const canReturnToResults = ayah !== undefined && ayah === findDestination

  useEffect(() => {
    if (canReturnToResults && findView === 'closed' && view === 'read') {
      resultsButton.current?.focus({ preventScroll: true })
    }
  }, [canReturnToResults, findView, view])

  useEffect(() => {
    function restoreFind() {
      const checkpoint = findCheckpoint.current
      if (!checkpoint) return

      if (window.location.search === checkpoint.from) {
        setFindView('results')
      } else if (
        new URLSearchParams(window.location.search).get('ayah') ===
        checkpoint.aayah
      ) {
        setFindView('closed')
      }
    }

    window.addEventListener('popstate', restoreFind)
    return () => window.removeEventListener('popstate', restoreFind)
  }, [])

  function rememberResult(ayah: string) {
    findCheckpoint.current = { from: window.location.search, aayah: ayah }
    setFindDestination(ayah)
    setFindView('closed')
  }

  return {
    findView,
    setFindView,
    resultsButton,
    findOpen,
    canReturnToResults,
    rememberResult,
  }
}
