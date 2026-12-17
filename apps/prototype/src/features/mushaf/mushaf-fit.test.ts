import { expect, it } from 'vitest'
import { getFittedFontSize } from './mushaf-fit'

it('limits the font size to fit the widest measured line with word spacing', () => {
  expect(
    getFittedFontSize([
      [800, 800],
      [600, 100, 100],
    ]),
  ).toBeCloseTo(6.05)
})
