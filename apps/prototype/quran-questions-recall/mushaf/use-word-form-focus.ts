import { useEffect, useRef } from 'react'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'

export function useWordFormFocus<T extends HTMLElement>(
  word: MushafWordActivation | undefined,
) {
  const target = useRef<T>(null)

  useEffect(() => {
    const element = target.current

    if (!element) return

    function showTarget(target: HTMLElement) {
      const form = target instanceof HTMLInputElement ? target.form : null

      if (
        form &&
        target.getBoundingClientRect().bottom -
          form.getBoundingClientRect().top <=
          window.innerHeight
      ) {
        form.scrollIntoView({ block: 'start' })
        return
      }

      target.scrollIntoView({ block: 'center' })
    }

    element.focus()
    showTarget(element)

    const page = word?.trigger.closest('section')

    if (!page || typeof ResizeObserver === 'undefined') return

    // The final pinch redraw can move the form after Safari has focused it.
    const observer = new ResizeObserver(() => {
      if (document.activeElement === element) showTarget(element)
    })

    observer.observe(page)

    return () => observer.disconnect()
  }, [word])

  return target
}
