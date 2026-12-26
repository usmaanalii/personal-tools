import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export function useReaderControls(findOpen: boolean) {
  const [controlsOpen, setControlsOpen] = useState(false)
  const restoreControlsFocus = useRef(false)
  const controls = useRef<HTMLElement>(null)
  const pageNavigation = useRef<HTMLElement>(null)
  const controlsToggle = useRef<HTMLButtonElement>(null)
  const focusRevealedControls = useRef<'read' | 'find' | undefined>(undefined)
  const controlsReadButton = useRef<HTMLButtonElement>(null)
  const controlsFindButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const target = focusRevealedControls.current
    if (!controlsOpen || findOpen || !target) return

    focusRevealedControls.current = undefined
    const element =
      target === 'read'
        ? controlsReadButton.current
        : controlsFindButton.current
    element?.focus({ preventScroll: true })
  }, [controlsOpen, findOpen])

  useEffect(() => {
    function restoreReadingMode(event: PageTransitionEvent) {
      if (!event.persisted) return

      restoreControlsFocus.current = controlsOpen
      setControlsOpen(false)
    }

    window.addEventListener('pageshow', restoreReadingMode)
    return () => window.removeEventListener('pageshow', restoreReadingMode)
  }, [controlsOpen])

  useLayoutEffect(() => {
    if (controlsOpen || !restoreControlsFocus.current) return

    restoreControlsFocus.current = false
    controlsToggle.current?.focus({ preventScroll: true })
  }, [controlsOpen])

  function closeControls() {
    setControlsOpen(false)
    controlsToggle.current?.focus({ preventScroll: true })
  }

  return {
    controlsOpen,
    setControlsOpen,
    closeControls,
    controls,
    pageNavigation,
    controlsToggle,
    controlsReadButton,
    controlsFindButton,
    focusRevealedControls,
  }
}
