import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import { reference } from '@prototype/src/features/recitation/reference'
import { features, decode, sampleRate } from './acoustic'
import { createMatcher, windows, type Passage } from './matcher'
import type { files } from './download'
import { load, releaseBuffer } from './assets'

type Input = { files: typeof files; samples: Float32Array }
export type Update =
  | { progress: number }
  | { passages: Passage[] }
  | { failed: true }

async function run({ samples, files }: Input) {
  const vocabulary: unknown = JSON.parse(
    new TextDecoder().decode(await load(files.vocabulary)),
  )
  if (
    !Array.isArray(vocabulary) ||
    !vocabulary.includes(' ') ||
    !vocabulary.every((item) => typeof item === 'string')
  )
    throw new Error('Invalid vocabulary')
  const filters = new Float32Array(await load(files.filters))
  const matcher = createMatcher(
    reference.packedAyahs.map(([surah, aayah, indices]) => ({
      surah,
      aayah,
      text: indices.map((i) => reference.dict[i]?.[0]).join(' '),
    })),
  )
  env.wasm.numThreads = 1
  env.wasm.proxy = false
  env.wasm.wasmBinary = await load(files.wasm)
  const model = await load(files.model)
  const session = await InferenceSession.create(new Uint8Array(model), {
    executionProviders: ['wasm'],
  })

  try {
    // The WASM session owns its copy of the graph after creation.
    releaseBuffer(model)

    const recognise = async (start: number, end: number) => {
      const chunk = samples.subarray(
        start * sampleRate,
        Math.round(end * sampleRate),
      )
      if (!chunk.some((value) => Math.abs(value) > 0.0001)) return []

      const { data, frames, validFrames } = features(chunk, filters)
      const outputs = await session.run({
        features: new Tensor('float32', data, [1, 80, frames]),
        lengths: new Tensor(
          'int64',
          BigInt64Array.of(BigInt(validFrames)),
          [1],
        ),
      })
      try {
        const scores = outputs['log_probs']
        const outputFrames = Number(outputs['out_lengths']?.data[0])
        const width = vocabulary.length + 1

        if (
          !(scores?.data instanceof Float32Array) ||
          scores.dims.at(-1) !== width ||
          !Number.isSafeInteger(outputFrames) ||
          outputFrames <= 0 ||
          outputFrames * width > scores.data.length
        )
          throw new Error('Invalid model output')

        const validScores = scores.data.subarray(0, outputFrames * width)
        return decode(validScores, vocabulary, end - start)
      } finally {
        for (const tensor of Object.values(outputs)) tensor.dispose()
      }
    }

    const ranges = windows(samples.length / sampleRate)

    for (const [i, [start, end]] of ranges.entries()) {
      matcher.add(start, await recognise(start, end))

      self.postMessage({
        progress: Math.round(((i + 1) * 100) / (ranges.length + 1)),
      } satisfies Update)
    }

    return await matcher.refineEnds(samples, recognise)
  } finally {
    await session.release()
  }
}

self.onmessage = ({ data }: MessageEvent<Input>) => {
  void run(data).then(
    (passages) => self.postMessage({ passages } satisfies Update),
    () => self.postMessage({ failed: true } satisfies Update),
  )
}
