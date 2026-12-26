import type { WordReference } from '@prototype/src/features/mushaf/mushaf-page'

const categories = ['Mistake', 'Peek', 'Tashkeel'] as const

export type Mark = {
  readonly kind: (typeof categories)[number]
  readonly ref: WordReference
}

function getInk(red: number, green: number, blue: number) {
  if (red > 200 && green >= 100 && green < 165 && blue < 65) return 'Tashkeel'
  if (red < 95 && green < 95 && blue < 95) return 'Plain'
  if (red < 100 || green > 110 || red - green < 45) return
  if (red >= 175 && red > 4 * green) return 'Mistake'
  if (red < 175 && green - blue > 20) return 'Peek'

  return undefined
}

function measureWord(image: ImageData, sheet: DOMRect, box: DOMRect) {
  const { width, height, data } = image
  const scaleX = width / sheet.width
  const scaleY = height / sheet.height
  const left = Math.round((box.left - sheet.left) * scaleX)
  const top = Math.round((box.top - sheet.top) * scaleY)
  const right = Math.round((box.right - sheet.left) * scaleX)
  const bottom = Math.round((box.bottom - sheet.top) * scaleY)
  const counts = { Mistake: 0, Peek: 0, Tashkeel: 0, Plain: 0 }
  const strokes = new Set<Mark['kind']>()

  for (let y = top; y < bottom; y++) {
    let previous: ReturnType<typeof getInk>

    for (let x = left; x < right; x++) {
      const offset = (y * width + x) * 4
      const ink = getInk(
        data[offset] ?? 0,
        data[offset + 1] ?? 0,
        data[offset + 2] ?? 0,
      )

      if (ink) counts[ink]++

      // LCD text rendering can give black strokes a one-pixel coloured fringe.
      if (ink && ink !== 'Plain' && ink === previous) strokes.add(ink)

      previous = ink
    }
  }

  const area = (right - left) * (bottom - top)
  const density =
    Object.values(counts).reduce((sum, count) => sum + count, 0) / area

  return { counts, density, strokes }
}

export function recognise(
  image: ImageData,
  sheet: DOMRect,
  words: ReadonlyMap<WordReference, HTMLElement>,
) {
  const ratio = (image.width * sheet.height) / (image.height * sheet.width)

  if (!words.size || Math.abs(ratio - 1) > 0.015) return null

  const readings = Array.from(words, ([ref, element]) => ({
    ref,
    ...measureWord(image, sheet, element.getBoundingClientRect()),
  }))
  const aligned = readings.filter(
    ({ density }) => density > 0.015 && density < 0.48,
  )

  if (aligned.length < readings.length * 0.96) return null

  return aligned.flatMap(({ ref, counts, strokes }) =>
    categories
      .filter((kind) => counts[kind] >= 5 && strokes.has(kind))
      .map((kind) => ({ kind, ref })),
  )
}
