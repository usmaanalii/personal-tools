import type { samples } from './samples'

export function playRecording(
  audio: HTMLAudioElement,
  recording: (typeof samples)[number],
) {
  audio.src = recording.url
  audio.currentTime = 0

  return audio.play()
}

export function jumpToMarker(
  audio: HTMLAudioElement,
  marker: Readonly<{ seconds: number }>,
) {
  audio.currentTime = marker.seconds

  return audio.play()
}

export function skip(audio: HTMLAudioElement, direction: 'forward' | 'back') {
  if (!Number.isFinite(audio.duration)) return

  const target = audio.currentTime + (direction === 'forward' ? 15 : -15)

  audio.currentTime = Math.max(0, Math.min(target, audio.duration))
}
