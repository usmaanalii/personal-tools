import { available, load, remove, save } from './assets'
import { installOffline } from '@prototype/src/features/recitation/offline-page'
import { z } from 'zod'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import worker from './recognition.worker?worker&url'

export const release = '8610befc93003013c54570f3c0b5319111dc0d35'
const model = 'mrmuminov/quran-fastconformer-ctc-ar'
const host = 'https://huggingface.co'
export const source = `${host}/${model}/tree/${release}`
const base = `${host}/${model}/resolve/${release}/`
export const files = {
  worker: new URL(worker, location.href).href,
  wasm: new URL(wasm, location.href).href,
  vocabulary: `${base}vocab.json`,
  filters: `${base}onnx/fb.bin`,
  model: `${base}onnx/model_int8.onnx`,
}

const size = z.int().positive()
const metadata = z.object({
  sha: z.literal(release),
  cardData: z.object({ license: z.literal('cc-by-4.0') }),
  siblings: z.array(z.object({ rfilename: z.string(), size: size.optional() })),
})
const localSizes = z.object({ worker: size, wasm: size })
const request = {
  credentials: 'same-origin',
  referrerPolicy: 'no-referrer',
  cache: 'no-store',
} as const

export async function checkDownload(signal: AbortSignal) {
  const [remote, local] = await Promise.all([
    fetch(`${host}/api/models/${model}/revision/${release}?blobs=true`, {
      ...request,
      signal,
    }),
    fetch(
      new URL(
        `${import.meta.env.BASE_URL}recitation-trial/sizes.json`,
        location.href,
      ),
      { ...request, signal },
    ),
  ])
  if (!remote.ok || !local.ok) throw new Error('Cannot check download')
  const { siblings } = metadata.parse(await remote.json())
  const sizes = localSizes.parse(await local.json())
  const assets = Object.entries(files).map(([key, url]) => ({
    url,
    bytes:
      key === 'worker' || key === 'wasm'
        ? sizes[key]
        : size.parse(
            siblings.find((file) => base + file.rfilename === url)?.size,
          ),
  }))
  return {
    files: assets,
    bytes: assets.reduce((sum, item) => sum + item.bytes, 0),
  }
}

export type Quote = Awaited<ReturnType<typeof checkDownload>>

export async function installed() {
  if (import.meta.env.PROD) await installOffline()
  if (!globalThis.indexedDB) return false
  return available(Object.values(files))
}

export async function prepare(
  quote: Quote,
  signal: AbortSignal,
  report: (progress: number) => void,
) {
  const estimate = await navigator.storage?.estimate?.()
  if (
    estimate?.quota !== undefined &&
    estimate.quota - (estimate.usage ?? 0) < quote.bytes
  )
    throw new DOMException('Insufficient space', 'QuotaExceededError')
  signal.throwIfAborted()
  await installOffline()
  signal.throwIfAborted()
  await remove()
  let received = 0
  try {
    for (const asset of quote.files) {
      const response = await fetch(asset.url, { ...request, signal })
      if (!response.ok || !response.body) throw new Error('Missing asset')
      await save(
        asset.url,
        asset.bytes,
        response.body,
        (bytes) => {
          received += bytes
          report(Math.floor((received * 100) / quote.bytes))
        },
        signal,
      )
    }
    signal.throwIfAborted()
    if (!(await installed())) throw new Error('Offline setup incomplete')
  } catch (reason) {
    await remove()
    throw reason
  }
}

export async function openWorker() {
  const url = URL.createObjectURL(
    new Blob([await load(files.worker)], { type: 'text/javascript' }),
  )
  try {
    return new Worker(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
