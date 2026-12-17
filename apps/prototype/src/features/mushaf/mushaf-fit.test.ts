import { expect, it } from 'vitest'
import { getFittedFontSize } from './mushaf-fit'

it('returns a fitted font size for two measured lines', () => {
  expect(
    getFittedFontSize([
      [800, 800],
      [600, 100, 100],
    ]),
  ).toBeCloseTo(6.05)
})
