import { expect, it } from 'vitest'
import { getPageCoverage } from './coverage'

it('returns zero percent when all occurrences are unknown', () => {
  expect(getPageCoverage(['unknown'])).toEqual({
    percent: 0,
    known: 0,
    verified: 1,
    unverified: 0,
  })
})

it('reports coverage unavailable when no occurrence is verified', () => {
  expect(getPageCoverage([])).toBeUndefined()
  expect(getPageCoverage(['unresolved'])).toBeUndefined()
})

it.each([
  [0, 100, 0, 0],
  [25, 75, 0, 25],
  [60, 30, 10, 60],
  [2, 1, 0, 67],
  [100, 0, 0, 100],
])(
  'returns %i known of %i unknown and %i unverified as %i percent',
  (known, unknown, unverified, percent) => {
    expect(
      getPageCoverage([
        ...Array<'known'>(known).fill('known'),
        ...Array<'unknown'>(unknown).fill('unknown'),
        ...Array<'unresolved'>(unverified).fill('unresolved'),
      ]),
    ).toEqual({ percent, known, verified: known + unknown, unverified })
  },
)
