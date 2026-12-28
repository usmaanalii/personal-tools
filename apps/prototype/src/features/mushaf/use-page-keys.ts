import { useEffect, useEffectEvent } from 'react'

export function usePageKeys(
  page: number,
  pageCount: number,
  onPageChange: (page: number) => void,
) {
  const turnPage = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

    const { target } = event

    if (!(target instanceof HTMLElement) || target.isContentEditable) return
    if (target.closest('input, textarea, select, dialog, [role="dialog"]'))
      return

    const destination = page + (event.key === 'ArrowLeft' ? 1 : -1)

    if (destination < 1 || destination > pageCount) return

    event.preventDefault()
    onPageChange(destination)
  })

  useEffect(() => {
    window.addEventListener('keydown', turnPage)

    return () => window.removeEventListener('keydown', turnPage)
  }, [])
}
