import type { SavedTake } from './takes'

export function buildTake(overrides: Partial<SavedTake> = {}): SavedTake {
  return {
    id: 1,
    audio: new Blob([], { type: 'audio/wav' }),
    passage: { surah: 112, fromAyah: 1, toAyah: 4 },
    verses: [1, 2, 3, 4].map((ayah) => ({ surah: 112, ayah })),
    matched: true,
    duration: 11,
    flags: [
      {
        type: 'checker',
        id: 'omission',
        v: 1,
        location: { surah: 112, ayah: 2, word: 1 },
        state: 'confirmed',
        errorClass: 'omitted_word',
        timeMs: 6360,
        confidence: 0.99,
      },
    ],
    decisions: {},
    missed: [],
    ...overrides,
  }
}
