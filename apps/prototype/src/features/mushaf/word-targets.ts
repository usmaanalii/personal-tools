import type { AyahLine } from '@digitalkhatt/text-component'
import type { MushafToken } from './mushaf-source'
import { getTokenText } from './reading-blocks'

function getWordIntervals(line: AyahLine, width: number) {
  const bounds = line.wordBounds

  if (!bounds) throw new Error('DigitalKhatt glyph counts differ')

  const scale = width / line.renderedWidth

  return bounds.map(({ start, end }, index) => {
    const previous = bounds[index - 1]
    const next = bounds[index + 1]
    const right = previous ? ((previous.end + start) / 2) * scale : 0
    const left = next ? ((end + next.start) / 2) * scale : width

    // Keep the gap tappable, but leave neighbouring strokes outside the tint.
    const insetLimit = (left - right) / 4
    const paddingRight = previous
      ? Math.min(insetLimit, Math.max(1, previous.end * scale - right + 1))
      : 0
    const paddingLeft = next
      ? Math.min(insetLimit, Math.max(1, left - next.start * scale + 1))
      : 0

    const overhangRight = previous ? 0 : Math.max(0, Math.ceil(-start * scale))
    const overhangLeft = next ? 0 : Math.max(0, Math.ceil(end * scale - width))

    return {
      right: right - overhangRight,
      left: left + overhangLeft,
      paddingRight: paddingRight + overhangRight,
      paddingLeft: paddingLeft + overhangLeft,
    }
  })
}

export function getWordTargets(
  element: HTMLElementTagNameMap['dk-text'],
  tokens: readonly MushafToken[],
) {
  const lines = element.layout?.lines
  const canvases = element.shadowRoot?.querySelectorAll('canvas')

  if (!lines || !canvases || lines.length !== canvases.length)
    throw new Error('Missing DigitalKhatt line geometry')

  const box = element.getBoundingClientRect()
  const parts = lines.flatMap((line, index) => {
    const canvas = canvases[index]

    if (!canvas) throw new Error('Missing DigitalKhatt line')

    const rect = canvas.getBoundingClientRect()
    const width =
      box.width *
      (line.scaleX === undefined ? Math.min(1, line.width / line.capacity) : 1)

    return getWordIntervals(line, width).map((interval) => ({
      ...interval,
      canvas,
      top: rect.top - box.top,
      height: rect.height,
    }))
  })

  const spans = tokens.reduce<readonly number[]>(
    (ends, token) =>
      ends.concat((ends.at(-1) ?? 0) + token.text.trim().split(/\s+/u).length),
    [],
  )

  if (spans.at(-1) !== parts.length)
    throw new Error('DigitalKhatt word count differs from the page')

  return tokens.flatMap((token, index) => {
    const { ref } = token
    const pieces = parts.slice(spans[index - 1] ?? 0, spans[index])
    const starts = pieces.filter(({ top }, i) => top !== pieces[i - 1]?.top)

    return starts.map(({ right, top, height, paddingRight, canvas }, part) => {
      const last = pieces.filter((piece) => piece.top === top).at(-1)

      if (!last) throw new Error('Missing DigitalKhatt word position')

      return {
        key: ref ? `${ref}-${part}` : `marker-${tokens[index - 1]?.ref}`,
        tokenIndex: index,
        canvas,
        ref,
        text: getTokenText(token),
        style: {
          top,
          right,
          height,
          width: last.left - right,
          paddingRight,
          paddingLeft: last.paddingLeft,
        },
      }
    })
  })
}

type WordTarget = ReturnType<typeof getWordTargets>[number]

function containsHighlight({ style }: WordTarget, x: number) {
  const { right, width, paddingLeft, paddingRight } = style

  return x >= right + paddingRight && x < right + width - paddingLeft
}

// A whole CSS pixel reported by touch can cover several canvas pixels.
function getTouchPixels(value: number, origin: number, scale: number) {
  const position = (value - origin) * scale

  if (!Number.isInteger(value)) return [Math.floor(position)]

  const first = Math.round(position)
  const length = Math.max(1, Math.round(position + scale) - first)

  return Array.from({ length }, (_, index) => first + index)
}

function getStrokeTarget(
  line: readonly WordTarget[],
  canvas: HTMLCanvasElement,
  right: number,
  x: number,
  y: number,
) {
  const rect = canvas.getBoundingClientRect()
  const scale = canvas.width / rect.width
  const context = canvas.getContext('2d')

  if (!context) return

  const { width, height } = canvas
  const columns = getTouchPixels(x, rect.left, scale).filter(
    (column) => column >= 0 && column < width,
  )
  const rows = getTouchPixels(y, rect.top, height / rect.height)
  const samples = rows.flatMap((row) => columns.map((col) => row * width + col))
  const pixels = context.getImageData(0, 0, width, height).data
  const alpha = (index: number) => pixels[index * 4 + 3] ?? 0
  const start = samples.reduce(
    (best, sample) => (alpha(sample) > alpha(best) ? sample : best),
    -1,
  )

  if (start < 0) return

  // Follow connected ink across the gap until it enters a word's highlight.
  const pending = new Set([start])

  for (const pixel of pending) {
    const col = pixel % width
    const distance = right - rect.left - (col + 0.5) / scale
    const owner = line.find((target) => containsHighlight(target, distance))

    if (owner) return owner

    for (const offset of [
      -1,
      1,
      -width,
      width,
      width + 1,
      width - 1,
      1 - width,
      -1 - width,
    ]) {
      const next = pixel + offset

      if (Math.abs((next % width) - col) <= 1 && pixels[next * 4 + 3])
        pending.add(next)
    }
  }

  return undefined
}

export function getTouchedWord(
  targets: ReturnType<typeof getWordTargets>,
  box: DOMRect,
  clientX: number,
  clientY: number,
) {
  const x = box.right - clientX
  const y = clientY - box.top
  const target = targets.find(
    ({ style }) =>
      x >= style.right &&
      x < style.right + style.width &&
      y >= style.top &&
      y < style.top + style.height,
  )

  if (!target) return

  if (containsHighlight(target, x)) return target.ref

  const line = targets.filter(({ canvas }) => canvas === target.canvas)
  const owner = getStrokeTarget(
    line,
    target.canvas,
    box.right,
    clientX,
    clientY,
  )

  return (owner ?? target).ref
}
