import type { MushafPageAssets } from './mushaf-source'

export const linePadding = 1.5
export const wordGap = 0.2
const readingWidth = 100 - 2 * linePadding
const maximumSize = 7
const defaultSize = 5.6

export function getFittedFontSize(lines: readonly (readonly number[])[]) {
  return lines.reduce((size, widths) => {
    const totalWidth = widths.reduce((sum, width) => sum + width, 0)
    if (totalWidth === 0) return size

    const availableWidth = readingWidth - wordGap * (widths.length - 1)
    return Math.min(size, (availableWidth * 100) / totalWidth)
  }, maximumSize)
}

export function measurePageFontSize({ number, lines, font }: MushafPageAssets) {
  if (number <= 2) return defaultSize

  const context = document.createElement('canvas').getContext('2d')
  if (!context) return defaultSize

  context.font = `100px "${font.family}"`
  const widths = lines.flatMap((line) =>
    line.type === 'ayah'
      ? [line.tokens.map((token) => context.measureText(token.glyph).width)]
      : [],
  )
  return getFittedFontSize(widths)
}
