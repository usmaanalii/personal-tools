import type { CSSProperties } from 'react'
import type { FittedPage } from './mushaf-resources'
import { linePaddingCqi, wordGapCqi } from './mushaf-fit'

export const pageSpacing: CSSProperties & Record<`--mushaf-${string}`, string> =
  {
    '--mushaf-line-padding': `${linePaddingCqi}cqi`,
    '--mushaf-word-gap': `${wordGapCqi}cqi`,
  }

export function getPageTypography(
  page: FittedPage,
): CSSProperties & Record<'--mushaf-glyph-size', string> {
  return {
    fontFamily: page.font.family,
    '--mushaf-glyph-size': `${page.fontSize}cqi`,
  }
}

export const linesClassName =
  'box-border pointer-events-none py-[7cqi] px-(--mushaf-line-padding) group-data-[layout=opening]/qul:py-[3cqi] group-data-[layout=second]/qul:py-[5cqi] group-data-[opening=true]/qul:px-[3cqi] group-data-[opening=true]/foundation:p-0 group-data-[layout=second]/foundation:pt-[24cqi]!'

export const lineClassName =
  'flex flex-nowrap items-baseline justify-between data-[centered=true]:justify-center h-[11.2cqi] gap-(--mushaf-word-gap) group-data-[layout=opening]/qul:h-[8.5cqi] group-data-[layout=second]/qul:h-[8cqi] group-data-[opening=true]/foundation:items-center group-data-[opening=true]/foundation:h-[10.2cqi] group-data-[opening=true]/foundation:gap-[0.25cqi] group-data-[layout=opening]/foundation:first:h-[22cqi] group-data-[layout=opening]/foundation:first:mb-[13cqi]'

export const glyphClassName =
  'flex-none font-[family-name:inherit] text-[length:var(--mushaf-glyph-size,5.6cqi)] leading-[1.35] [text-rendering:geometricPrecision] [unicode-bidi:isolate-override] group-data-layout/foundation:whitespace-pre group-data-[opening=true]/foundation:text-[6.2cqi] group-data-[opening=true]/foundation:leading-none'

const qulLayout = {
  sheet:
    'group/qul data-[opening=true]:[--mushaf-width-limit:calc(var(--mushaf-available-height)*1.21951)] data-[opening=true]:aspect-100/74',
  openingPageNumber: true,
}

export const layouts = {
  'qul-1421h': qulLayout,
  'qul-1405h': qulLayout,
  'foundation-1441h': {
    sheet:
      'group/foundation data-[opening=true]:[--mushaf-width-limit:calc(var(--mushaf-available-height)*443/624)] data-[opening=true]:aspect-443/624',
    openingPageNumber: false,
  },
} as const

export function getPageLayout(number: number) {
  if (number > 2) return 'ordinary'

  return number === 2 ? 'second' : 'opening'
}
