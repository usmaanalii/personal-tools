import { useRef, type TouchEvent } from 'react'
import { getPinchZoom, getZoom } from './zoom'

export function usePinchZoom(
  zoom: number,
  setZoom: ((value: number) => void) | undefined,
) {
  const start = useRef<{
    readonly zoom: number
    readonly touches: TouchEvent['touches']
  } | null>(null)
  const wheelZoom = useRef(zoom)
  const gestureZoom = useRef<number | null>(null)

  const endPinch = () => {
    start.current = null
  }

  return {
    ref(element: HTMLDivElement | null) {
      if (!element || !setZoom) return

      const onWheel = (event: WheelEvent) => {
        if (!event.ctrlKey) return

        event.preventDefault()

        if (gestureZoom.current !== null) return

        const previous =
          Math.round(wheelZoom.current) === zoom ? wheelZoom.current : zoom
        const next = previous * Math.exp(-event.deltaY / 100)
        const rounded = getZoom(next)

        wheelZoom.current = rounded === Math.round(next) ? next : rounded
        setZoom(rounded)
      }

      const onGestureStart = (event: Event) => {
        event.preventDefault()
        gestureZoom.current = zoom
      }

      const onGestureChange = (event: Event) => {
        event.preventDefault()

        if (start.current || gestureZoom.current === null) return
        if (!('scale' in event) || typeof event.scale !== 'number') return

        setZoom(getZoom(gestureZoom.current * event.scale))
      }

      const onGestureEnd = () => {
        gestureZoom.current = null
      }

      const controller = new AbortController()
      const options = { signal: controller.signal, passive: false }

      element.addEventListener('wheel', onWheel, options)
      element.addEventListener('gesturestart', onGestureStart, options)
      element.addEventListener('gesturechange', onGestureChange, options)
      element.addEventListener('gestureend', onGestureEnd, options)

      return () => controller.abort()
    },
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
