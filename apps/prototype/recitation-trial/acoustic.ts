import FFT from 'fft.js'
import type { HeardWord } from './matcher'

export const sampleRate = 16000

export function getSustainedEnd(
  samples: Float32Array,
  end: number,
  limit: number,
) {
  const frame = sampleRate / 10
  const start = Math.round(end * sampleRate)
  const stop = Math.min(
    samples.length,
    limit * sampleRate,
    start + 5 * sampleRate,
  )
  const power = (offset: number, length: number) =>
    samples
      .subarray(offset, offset + length)
      .reduce((sum, value) => sum + value * value, 0) / length

  const threshold = power(Math.max(0, start - 5 * frame), 5 * frame) / 16
  let quiet = 0

  for (let i = start; i + frame <= stop; i += frame) {
    quiet = power(i, frame) < threshold ? quiet + 1 : 0

    if (quiet === 5) return (i - 4 * frame) / sampleRate
  }

  return end
}

const bands = 80
const bins = 257
const hann = Float64Array.from(
  { length: 400 },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 399),
)

function suppressSteadyNoise(power: Float64Array) {
  const floor = power.slice().sort()[Math.floor(power.length / 5)] ?? 0
  let previous = 0

  for (const [frame, current] of power.entries()) {
    const local = (previous + current + (power[frame + 1] ?? 0)) / 3
    const gain = local / (local + 4 * floor + 1e-12)
    power[frame] = current * gain ** 2
    previous = current
  }
}

// NeMo mono log-mel input, with the release's own mel filter bank.
export function features(samples: Float32Array, filters: Float32Array) {
  if (filters.length !== bands * bins) throw new Error('Invalid filter bank')
  const validFrames = Math.floor(samples.length / 160)
  const frames = validFrames + 1
  const logMel = new Float64Array(frames * bands)
  const fft = new FFT(512)
  const input = new Float64Array(512)
  const spectrum = new Float64Array(1024)
  const power = Array.from(
    { length: bins },
    () => new Float64Array(validFrames),
  )
  const weights = Array.from({ length: bands }, (_, band) => {
    const result: { bin: number; weight: number }[] = []
    filters.subarray(band * bins, (band + 1) * bins).forEach((weight, bin) => {
      if (weight) result.push({ bin, weight })
    })
    return result
  })
  for (let frame = 0; frame < validFrames; frame++) {
    for (let i = 0; i < hann.length; i++) {
      const n = frame * 160 + i - 200
      input[i + 56] =
        n < 0 || n >= samples.length
          ? 0
          : ((samples[n] ?? 0) - 0.97 * (samples[n - 1] ?? 0)) * (hann[i] ?? 0)
    }
    fft.realTransform(spectrum, input)
    power.forEach((bin, k) => {
      bin[frame] = (spectrum[k * 2] ?? 0) ** 2 + (spectrum[k * 2 + 1] ?? 0) ** 2
    })
  }

  power.forEach(suppressSteadyNoise)

  for (let frame = 0; frame < validFrames; frame++) {
    weights.forEach((filter, band) => {
      let energy = 0
      for (const { bin, weight } of filter)
        energy += (power[bin]?.[frame] ?? 0) * weight
      logMel[band * frames + frame] = Math.log(energy + 2 ** -24)
    })
  }

  const data = new Float32Array(frames * bands)

  for (let i = 0; i < data.length; i += frames) {
    const row = logMel.subarray(i, i + validFrames)
    const mean = row.reduce((sum, v) => sum + v, 0) / validFrames
    const deviation = Math.sqrt(
      row.reduce((sum, v) => sum + (v - mean) ** 2, 0) /
        Math.max(1, validFrames - 1),
    )

    row.forEach((v, j) => {
      data[i + j] = (v - mean) / (deviation + 1e-5)
    })
  }

  return { data, frames, validFrames }
}

export function decode(
  scores: Float32Array,
  vocabulary: readonly string[],
  seconds: number,
) {
  const width = vocabulary.length + 1
  if (!scores.length || scores.length % width)
    throw new Error('Invalid CTC scores')
  const step = seconds / (scores.length / width)
  const words: HeardWord[] = []
  let previous = -1
  let current: HeardWord | undefined
  for (let i = 0; i < scores.length; i += width) {
    let best = -Infinity
    let id = -1
    for (let j = 0; j < width; j++) {
      const score = scores[i + j]
      if (score !== undefined && score > best) {
        best = score
        id = j
      }
    }
    const letter = vocabulary[id]
    if (letter && id !== previous) {
      if (!letter.trim()) current = undefined
      else {
        const start = (i / width) * step
        if (!current) {
          current = { word: '', start, end: start }
          words.push(current)
        }
        current.word += letter
        current.end = start + step
      }
    }
    previous = id
  }
  return words
}
