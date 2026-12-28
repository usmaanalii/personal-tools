import type { AyahLine } from '@digitalkhatt/text-component'
import type { MushafToken } from '../src/features/mushaf/mushaf-source'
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

    return { right, left, paddingRight, paddingLeft }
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

    return starts.map(({ right, top, height, paddingRight }, part) => {
      const last = pieces.filter((piece) => piece.top === top).at(-1)

      if (!last) throw new Error('Missing DigitalKhatt word position')

      return {
        key: ref ? `${ref}-${part}` : `marker-${tokens[index - 1]?.ref}`,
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
