import type { Cleanup } from './memos'

export async function renderCleanup(
  file: File,
  edit: Omit<Cleanup, 'bytes'>,
): Promise<Cleanup> {
  const rate = 44100
  const decoder = new OfflineAudioContext(1, 1, rate)
  const original = await decoder.decodeAudioData(await file.arrayBuffer())
  const frames = Math.round((edit.end - edit.start) * rate)
  const context = new OfflineAudioContext(
    original.numberOfChannels,
    frames,
    rate,
  )
  const source = context.createBufferSource()
  source.buffer = original

  if (edit.reduceNoise) {
    const filter = context.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 70
    filter.Q.value = -3
    source.connect(filter).connect(context.destination)
  } else {
    source.connect(context.destination)
  }

  source.start(0, edit.start)
  const audio = await context.startRendering()

  return { ...edit, bytes: encodeWave(audio) }
}

function encodeWave(audio: AudioBuffer) {
  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) =>
    audio.getChannelData(index),
  )
  const stride = channels.length * 2
  const size = audio.length * stride
  const bytes = new ArrayBuffer(44 + size)
  const view = new DataView(bytes)
  const header = new Uint8Array(bytes, 0, 44)
  const encoder = new TextEncoder()

  header.set(encoder.encode('RIFF'))
  view.setUint32(4, 36 + size, true)
  header.set(encoder.encode('WAVEfmt '), 8)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels.length, true)
  view.setUint32(24, audio.sampleRate, true)
  view.setUint32(28, audio.sampleRate * stride, true)
  view.setUint16(32, stride, true)
  view.setUint16(34, 16, true)
  header.set(encoder.encode('data'), 36)
  view.setUint32(40, size, true)

  channels.forEach((channel, index) => {
    channel.forEach((sample, frame) => {
      const value = Math.max(-1, Math.min(1, sample))

      view.setInt16(
        44 + frame * stride + index * 2,
        Math.round(value * 32767),
        true,
      )
    })
  })

  return bytes
}
