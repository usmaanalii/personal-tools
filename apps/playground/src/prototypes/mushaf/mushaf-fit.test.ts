import { expect, it } from 'vitest'
import { getFittedFontSize } from './mushaf-fit'

it('fits all lines with space between their words', () => {
  expect(
    getFittedFontSize([
      [800, 800],
      [600, 100, 100],
    ]),
  ).toBeCloseTo(5.8625)
})
