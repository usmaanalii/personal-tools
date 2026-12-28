import first from './253-257.mp3'
import second from './255-257.mp3'
import third from './255.mp3'
import firstWave from './253-257.png'
import secondWave from './255-257.png'
import thirdWave from './255.png'

export const samples = [
  {
    source: 'Sample A',
    url: first,
    seconds: 60,
    waveform: firstWave,
    markers: [{ aayah: 255, seconds: 24 }],
    passages: [{ surah: 2, first: 253, last: 257 }],
  },
  {
    source: 'Sample B',
    url: second,
    seconds: 36,
    waveform: secondWave,
    markers: [],
    passages: [{ surah: 2, first: 255, last: 257 }],
  },
  {
    source: 'Sample C',
    url: third,
    seconds: 24,
    waveform: thirdWave,
    markers: [],
    passages: [{ surah: 2, first: 255, last: 255 }],
  },
] as const
