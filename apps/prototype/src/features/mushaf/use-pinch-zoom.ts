import { useRef, type TouchEvent } from 'react'
import { getPinchZoom } from './zoom'

export function usePinchZoom(
  zoom: number,
  setZoom: ((value: number) => void) | undefined,
) {
  const start = useRef<{
    readonly zoom: number
    readonly touches: TouchEvent['touches']
  } | null>(null)
  const endPinch = () => {
    start.current = null
  }
  return {
    onTouchStartCapture({ touches }: TouchEvent) {
      start.current = touches.length === 2 ? { zoom, touches } : null
    },
    onTouchMoveCapture({ touches }: TouchEvent) {
      const initial = start.current

      if (initial && touches.length === 2)
        setZoom?.(getPinchZoom(initial.zoom, initial.touches, touches))
    },
    onTouchEndCapture: endPinch,
    onTouchCancelCapture: endPinch,
  }
}
