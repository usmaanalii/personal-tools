import type { MushafPageAssets } from './mushaf-source'

export const linePaddingCqi = 1.5
export const wordGapCqi = 0.2
const readingWidthCqi = 100 - 2 * linePaddingCqi
const maximumSizeCqi = 7
const defaultSizeCqi = 5.6

export function getFittedFontSize(lines: readonly (readonly number[])[]) {
  return lines.reduce((size, widths) => {
    const totalWidthPx = widths.reduce((sum, width) => sum + width, 0)
    if (totalWidthPx === 0) return size

    const availableWidthCqi = readingWidthCqi - wordGapCqi * (widths.length - 1)
    return Math.min(size, (availableWidthCqi * 100) / totalWidthPx)
  }, maximumSizeCqi)
}

export function measurePageFontSize({ number, lines, font }: MushafPageAssets) {
  if (number <= 2) return defaultSizeCqi

  const context = document.createElement('canvas').getContext('2d')
  if (!context) return defaultSizeCqi

  context.font = `100px "${font.family}"`
  const widths = lines.flatMap((line) =>
    line.type === 'ayah'
      ? [line.tokens.map((token) => context.measureText(token.glyph).width)]
      : [],
  )
  return getFittedFontSize(widths)
}
