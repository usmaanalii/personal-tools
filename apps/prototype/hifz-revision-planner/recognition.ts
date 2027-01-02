import type { WordReference } from '@prototype/src/features/mushaf/mushaf-page'

export const categories = ['Mistake', 'Peek', 'Tashkeel'] as const

export type Mark = {
  readonly kind: (typeof categories)[number]
  readonly ref: WordReference
}

const minimumInkDensity = 0.015

function isPlainInk(red: number, green: number, blue: number) {
  return red < 95 && green < 95 && blue < 95
}

function getInk(
  red: number,
  green: number,
  blue: number,
  allowLightInk: boolean,
) {
  if (red > 200 && green >= 100 && green < 165 && blue < 65) return 'Tashkeel'
  if (
    allowLightInk &&
    red > 210 &&
    green >= 155 &&
    green < 215 &&
    red - green >= 20 &&
    green - blue >= 42
  )
    return 'Tashkeel'
  if (isPlainInk(red, green, blue)) return 'Plain'
  if (red < 100 || green > 150 || red - green < 14) return
  if (red >= 175 && red > 4 * green) return 'Mistake'
  if (red < 175 && red - green >= 45 && green <= 110 && green - blue > 20)
    return 'Peek'

  if (!allowLightInk) return

  if (
    red >= 190 &&
    green >= 100 &&
    red - green >= 70 &&
    Math.abs(green - blue) < 25
  )
    return 'Mistake'
  if (red < 185 && green - blue >= 10) return 'Peek'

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
  const area = (right - left) * (bottom - top)
  let palePixels = 0
  let blackPixels = 0
  let colouredPairs = 0

  // Black lettering can have brown or coral fringes after rendering and JPEG compression.
  for (let y = top; y < bottom; y++) {
    let previous: ReturnType<typeof getInk>

    for (let x = left; x < right; x++) {
      const offset = (y * width + x) * 4
      const green = data[offset + 1] ?? 0
      const blue = data[offset + 2] ?? 0
      const ink = getInk(data[offset] ?? 0, green, blue, true)

      if (green > 200 && blue > 185) palePixels++
      if (ink === 'Plain') blackPixels++
      if (ink && ink !== 'Plain' && ink === previous) colouredPairs++

      previous = ink
    }
  }

  const allowLightInk =
    palePixels > area / 2 &&
    (blackPixels < area * minimumInkDensity ||
      colouredPairs > blackPixels * 0.1)

  for (let y = top; y < bottom; y++) {
    let previous: ReturnType<typeof getInk>

    for (let x = left; x < right; x++) {
      const offset = (y * width + x) * 4
      const ink = getInk(
        data[offset] ?? 0,
        data[offset + 1] ?? 0,
        data[offset + 2] ?? 0,
        allowLightInk,
      )

      if (ink) counts[ink]++

      // LCD text rendering can give black strokes a one-pixel coloured fringe.
      if (ink && ink !== 'Plain' && ink === previous) strokes.add(ink)

      previous = ink
    }
  }

  const density =
    Object.values(counts).reduce((sum, count) => sum + count, 0) / area

  return { counts, density, strokes }
}

function getTextCentres({ data, width, height }: ImageData) {
  const rows = Array.from({ length: height }, (_, y) => y).filter((y) => {
    const start = y * width * 4
    let ink = 0

    for (let offset = start + 1; offset < start + width * 4; offset += 4) {
      if ((data[offset] ?? 255) < 120) ink++
    }

    return ink >= width * 0.06
  })

  // Bridge gaps within a line, then ignore short bands such as the page number.
  const gap = width * 0.025
  const starts = rows.filter(
    (y, index) => y - (rows[index - 1] ?? -height) > gap,
  )
  const ends = rows.filter(
    (y, index) => (rows[index + 1] ?? height * 2) - y > gap,
  )

  return starts.flatMap((start, index) => {
    const end = ends[index] ?? start

    return end - start >= width * 0.025 ? [(start + end) / 2] : []
  })
}

function getSheetBounds(
  image: ImageData,
  sheet: DOMRect,
  boxes: readonly DOMRect[],
) {
  const ratio = (image.width * sheet.height) / (image.height * sheet.width)

  if (Math.abs(ratio - 1) <= 0.015) return sheet
  if (ratio > 1) return null

  const printed = new Set(boxes.map((box) => box.top + box.height / 2))

  if (printed.size < 2) return null

  const top = Math.min(...printed)
  const bottom = Math.max(...printed)
  const lineHeight = (bottom - top) / (printed.size - 1)
  const bands = getTextCentres(image)
  const extra = bands.length - printed.size

  // A Surah heading and Basmala can register as ink above the first word row.
  if (extra < 0 || top - sheet.top < (extra + 0.5) * lineHeight) return null

  const centres = bands.slice(extra)
  const first = Math.min(...centres)
  const last = Math.max(...centres)
  const scale = (last - first) / (bottom - top)
  const spacing = (last - first) / (centres.length - 1)

  if (Math.abs((scale * sheet.width) / image.width - 1) > 0.1) return null
  if (
    centres.some(
      (y, index) => Math.abs(y - first - index * spacing) > spacing * 0.25,
    )
  )
    return null

  return new DOMRect(
    sheet.left,
    top - first / scale,
    sheet.width,
    image.height / scale,
  )
}

export function recognise(
  image: ImageData,
  sheet: DOMRect,
  words: ReadonlyMap<WordReference, HTMLElement>,
) {
  const positions = Array.from(words, ([ref, element]) => ({
    ref,
    box: element.getBoundingClientRect(),
  }))
  const bounds = getSheetBounds(
    image,
    sheet,
    positions.map(({ box }) => box),
  )

  if (!words.size || !bounds) return null

  const readings = positions.map(({ ref, box }) => ({
    ref,
    ...measureWord(image, bounds, box),
  }))
  const aligned = readings.filter(
    ({ density }) => density > minimumInkDensity && density < 0.48,
  )

  if (aligned.length < readings.length * 0.96) return null

  return aligned.flatMap(({ ref, counts, strokes }) =>
    categories
      .filter((kind) => counts[kind] >= 5 && strokes.has(kind))
      .filter((kind) => kind !== 'Peek' || counts.Peek * 4 >= counts.Mistake)
      .map((kind) => ({ kind, ref })),
  )
}
