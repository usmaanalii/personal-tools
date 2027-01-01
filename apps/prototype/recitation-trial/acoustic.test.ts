import { expect, it } from 'vitest'
import { decode, features, getSustainedEnd, sampleRate } from './acoustic'

it('ends a held word at the first sustained pause before the next voice', () => {
  const samples = new Float32Array(6 * sampleRate)
  samples.fill(0.2, 0, 4 * sampleRate)
  samples.fill(0, 2 * sampleRate, 2.1 * sampleRate)
  samples.fill(0.4, 5 * sampleRate)

  const end = getSustainedEnd(samples, 1, 6)

  expect(end).toBe(4)
})

it('preserves the timing of a quiet burst in a band with a louder steady tone', () => {
  const samples = Float32Array.from({ length: sampleRate }, (_, i) => {
    const time = i / sampleRate
    const tone = Math.sin(2 * Math.PI * 500 * time)
    const burst =
      time >= 0.4 && time < 0.6 ? Math.sin(2 * Math.PI * 750 * time) : 0

    return 0.2 * tone + 0.03 * burst
  })

  const filters = new Float32Array(80 * 257)
  filters[16] = 1
  filters[24] = 1

  const { data } = features(samples, filters)

  expect(data[50]).toBeGreaterThan(1.5)
  expect(data[20]).toBeLessThan(0)
  expect(data[80]).toBeLessThan(0)
})

it('collapses repeated CTC labels with a blank reset and keeps word times', () => {
  const scores = [0, 0, 3, 0, 2, 1, 3].flatMap((id) =>
    [0, 1, 2, 3].map((i) => (i === id ? 1 : -1)),
  )
  expect(decode(new Float32Array(scores), ['ب', 'ت', ' '], 7)).toEqual([
    { word: 'بب', start: 0, end: 4 },
    { word: 'ت', start: 5, end: 6 },
  ])
})

it('returns three normalised frames and a zero padding frame per band for a 30 ms impulse', () => {
  const filters = new Float32Array(80 * 257)
  filters[0] = 1
  const samples = new Float32Array(480)
  samples[0] = 1

  const { data, frames, validFrames } = features(samples, filters)

  expect(frames).toBe(4)
  expect(validFrames).toBe(3)
  expect(data).toHaveLength(320)
  expect(data.slice(0, 4)).toEqual(
    Float32Array.of(
      1.0589123964309692,
      -0.13067767024040222,
      -0.9282346963882446,
      0,
    ),
  )
  expect(data.slice(4)).toEqual(new Float32Array(316))
})
