import { type HTMLAttributes, useRef } from 'react'
import type { MushafPageProps } from './mushaf-page'

export function usePageSwipe(
  number: number,
  pageCount: number,
  onPageSwipe: MushafPageProps['onPageSwipe'],
) {
  const touchStart = useRef<{ x: number; y: number; page: number } | null>(null)
  const ignoreSwipeClick = useRef(false)

  return {
    onPointerDown: () => {
      ignoreSwipeClick.current = false
    },
    onClickCapture: (event) => {
      if (!ignoreSwipeClick.current || event.detail === 0) return

      ignoreSwipeClick.current = false
      event.preventDefault()
      event.stopPropagation()
    },
    onTouchStart: onPageSwipe
      ? (event) => {
          ignoreSwipeClick.current = false
          const touch =
            event.touches.length === 1 ? event.touches[0] : undefined

          touchStart.current = touch
            ? { x: touch.clientX, y: touch.clientY, page: number }
            : null
        }
      : undefined,
    onTouchCancel: () => {
      touchStart.current = null
    },
    onTouchEnd: onPageSwipe
      ? (event) => {
          const start = touchStart.current

          touchStart.current = null

          const touch = event.changedTouches[0]

          if (
            !start ||
            start.page !== number ||
            !touch ||
            event.touches.length !== 0
          )
            return

          const horizontal = touch.clientX - start.x
          const vertical = touch.clientY - start.y

          if (
            Math.abs(horizontal) < 60 ||
            Math.abs(horizontal) <= Math.abs(vertical) * 1.5
          )
            return

          ignoreSwipeClick.current = true
          const selection = document.getSelection()
          if (
            selection &&
            !selection.isCollapsed &&
            event.currentTarget.contains(selection.anchorNode)
          )
            return

          if (event.cancelable) event.preventDefault()
          const nextPage = number + (horizontal > 0 ? 1 : -1)

          onPageSwipe(
            nextPage >= 1 && nextPage <= pageCount ? nextPage : undefined,
          )
        }
      : undefined,
  } satisfies HTMLAttributes<HTMLDivElement>
}
