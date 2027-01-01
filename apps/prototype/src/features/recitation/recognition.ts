import {
  ayahsRecited,
  type MemorizationPassage,
  type Tilawa,
} from '@tilawa/core'
import { createTilawa } from '@tilawa/core/web'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url'
import runtime from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.mjs?url'
import { reference } from './reference'

const setupKey = 'tilawa-lab:prepared-v6'

function directory(path: string) {
  return new URL('.', new URL(path, location.href)).href
}

async function installOffline() {
  const registration =
    (await navigator.serviceWorker.getRegistration(location.href)) ??
    (await navigator.serviceWorker.register('./offline.js'))
  const worker = registration.installing

  if (!worker || registration.active) return

  await new Promise<void>((resolve, reject) => {
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated') resolve()
      if (worker.state === 'redundant')
        reject(new Error('Offline installation failed'))
    })
  })
}

export async function prepareEngine(report: (message: string) => void) {
  if (import.meta.env.PROD) await installOffline()

  const engine = await loadEngine(report)

  if (import.meta.env.PROD) localStorage.setItem(setupKey, 'yes')

  return engine
}

export function loadEngine(
  report: (message: string) => void,
  signal?: AbortSignal,
) {
  if (directory(runtime) !== directory(wasm))
    throw new Error('Runtime files must share a directory')

  return createTilawa({
    ...(signal && { signal }),
    reference,
    telemetry: false,
    wasmPaths: directory(wasm),
    onProgress: ({ stage, fraction }) =>
      report(
        stage === 'model'
          ? `Loading model · ${Math.round(fraction * 100)}%`
          : 'Starting Tilawa…',
      ),
  })
}

export async function restoreEngine(report: (message: string) => void) {
  if (
    !import.meta.env.PROD ||
    !navigator.serviceWorker ||
    !localStorage.getItem(setupKey)
  )
    return undefined
  const registration = await navigator.serviceWorker.getRegistration(
    location.href,
  )

  if (!registration?.active) return undefined

  return prepareEngine(report)
}

export function startRecitation(
  engine: Tilawa,
  passage: MemorizationPassage | null,
) {
  const policy = { pronunciation: true }

  return passage
    ? engine.startMemorization(passage, policy)
    : engine.startFreeRecitation(policy)
}

export async function analyse(
  engine: Tilawa,
  audio: Blob,
  passage: MemorizationPassage | null,
) {
  const context = new OfflineAudioContext(1, 1, 16000)
  const decoded = await context.decodeAudioData(await audio.arrayBuffer())
  const samples = decoded.getChannelData(0)
  const session = startRecitation(engine, passage)
  const chunkSize = 4800
  const chunks = Array.from(
    { length: Math.ceil(samples.length / chunkSize) },
    (_, i) => samples.subarray(i * chunkSize, (i + 1) * chunkSize),
  )
  const events = (
    await Promise.all(
      chunks.map((chunk) => session.pushAudio(chunk, decoded.sampleRate)),
    )
  )
    .flat()
    .concat(await session.end())
  const matched = ayahsRecited(events)
  const verses = passage
    ? reference.packedAyahs
        .filter(
          ([s, a]) =>
            s === passage.surah && a >= passage.fromAyah && a <= passage.toAyah,
        )
        .map(([surah, ayah]) => ({ surah, ayah }))
    : matched

  return {
    audio,
    passage,
    verses,
    matched: matched.length > 0,
    duration: decoded.duration,
    flags: session.mistakes(),
  }
}

export type Take = Awaited<ReturnType<typeof analyse>>
