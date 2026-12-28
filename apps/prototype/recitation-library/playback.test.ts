import { assert, expect, it, vi } from 'vitest'
import { getRecordings } from './library'
import { jumpToMarker, playRecording, skip } from './playback'
import { samples } from './samples'

it('plays the full 253–257 sample from the beginning when found at 2:255', async () => {
  const audio = new Audio()
  const play = vi.spyOn(audio, 'play').mockResolvedValue()
  const [result] = getRecordings(samples, 2, 255)

  assert.isDefined(result)
  audio.currentTime = 31

  await playRecording(audio, result.recording)

  expect(audio.src).toMatch(/\/253-257\.mp3$/)
  expect(audio.currentTime).toBe(0)
  expect(play).toHaveBeenCalledOnce()
})

it('jumps to 2:255 in the first sample and plays on the original timeline', async () => {
  const audio = new Audio(samples[0].url)
  const play = vi.spyOn(audio, 'play').mockResolvedValue()
  const original = audio.src
  const marker = samples[0].markers.find(({ aayah }) => aayah === 255)

  assert.isDefined(marker)

  await jumpToMarker(audio, marker)

  expect(audio.src).toBe(original)
  expect(audio.currentTime).toBe(24)
  expect(play).toHaveBeenCalledOnce()
})

it('skips 15 seconds each way and stays within the original recording', () => {
  const audio = new Audio()
  vi.spyOn(audio, 'duration', 'get').mockReturnValue(40)
  audio.currentTime = 12

  skip(audio, 'forward')

  expect(audio.currentTime).toBe(27)

  skip(audio, 'forward')

  expect(audio.currentTime).toBe(40)

  skip(audio, 'back')

  expect(audio.currentTime).toBe(25)

  audio.currentTime = 10
  skip(audio, 'back')

  expect(audio.currentTime).toBe(0)
})

it('leaves the position unchanged while the recording duration is unknown', () => {
  const audio = new Audio()

  skip(audio, 'forward')

  expect(audio.currentTime).toBe(0)
})
