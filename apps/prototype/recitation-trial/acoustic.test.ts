import { expect, it } from 'vitest'
import { decode, features } from './acoustic'

it('collapses repeated CTC labels with a blank reset and keeps word times', () => {
  const scores = [0, 0, 3, 0, 2, 1, 3].flatMap((id) =>
    [0, 1, 2, 3].map((i) => (i === id ? 1 : -1)),
  )
  expect(decode(new Float32Array(scores), ['ب', 'ت', ' '], 7)).toEqual([
    { word: 'بب', start: 0, end: 4 },
    { word: 'ت', start: 5, end: 6 },
  ])
})

it('normalises 80 mel channels over a centred 10 ms hop with finite silence', () => {
  const filters = new Float32Array(80 * 257)
  filters[0] = 1
  const samples = new Float32Array(480)
  samples[0] = 1
  const { data, frames } = features(samples, filters)

  expect(frames).toBe(4)
  expect(data).toHaveLength(320)
  expect(data[0]).toBeCloseTo(1.37456, 4)
  expect(data.slice(4)).toEqual(new Float32Array(316))
})
