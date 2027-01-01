import { remove } from './assets'
import { sampleRate } from './acoustic'
import {
  checkDownload,
  installed,
  openWorker,
  prepare,
  files,
} from './download'
import type { Passage } from './matcher'
import type { Update } from './recognition.worker'

async function decodeMemo(file: File, signal: AbortSignal) {
  const bytes = await file.arrayBuffer()
  signal.throwIfAborted()
  const context = new OfflineAudioContext(1, 1, sampleRate)
  const decoded = await context.decodeAudioData(bytes)
  signal.throwIfAborted()
  const samples = new Float32Array(decoded.length)
  decoded.copyFromChannel(samples, 0)
  if (decoded.numberOfChannels > 1) {
    const channel = new Float32Array(decoded.length)
    for (let c = 1; c < decoded.numberOfChannels; c++) {
      decoded.copyFromChannel(channel, c)
      for (let i = 0; i < samples.length; i++)
        samples[i] = (samples[i] ?? 0) + (channel[i] ?? 0)
    }
    for (let i = 0; i < samples.length; i++)
      samples[i] = (samples[i] ?? 0) / decoded.numberOfChannels
  }
  return samples
}

async function analyse(
  file: File,
  signal: AbortSignal,
  report: (progress: number) => void,
) {
  const samples = await decodeMemo(file, signal)
  const worker = await openWorker()
  try {
    signal.throwIfAborted()
    return await new Promise<Passage[]>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
      })
      worker.onerror = () => reject(new Error('Worker failed'))
      worker.onmessage = ({ data }: MessageEvent<Update>) => {
        if ('passages' in data) resolve(data.passages)
        else if ('progress' in data) report(data.progress)
        else reject(new Error('Recognition failed'))
      }
      worker.postMessage({ files, samples }, [samples.buffer])
    })
  } finally {
    worker.terminate()
  }
}

export const recognition = {
  checkDownload,
  installed,
  prepare,
  remove,
  analyse,
}
