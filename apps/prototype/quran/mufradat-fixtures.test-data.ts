import {
  MufradatEntrySchema,
  type MufradatEntry,
} from '@scratch-pages/api-contracts/quran'
import { reviewedMufradatEntries } from '../data/mufradat/reviewed-entries.test-data'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'

export function buildMufradatWord() {
  return buildWord({
    position: 4,
    arabic: 'ٱلرَّحِيمِ',
    meaning: 'the Most Merciful',
    transliteration: 'r-raḥīmi',
    grammar: {
      status: 'available',
      segments: [
        {
          kind: 'stem',
          arabic: 'رحيم',
          partOfSpeech: 'ADJ',
          root: 'رحم',
          lemma: 'رَحِيم',
          features: [],
        },
      ],
    },
  })
}

export function buildMufradatEntry(
  id = 'jk-l5840',
  overrides: Partial<MufradatEntry> = {},
): MufradatEntry {
  const reviewed = reviewedMufradatEntries.find((entry) => entry.id === id)
  if (!reviewed) throw new Error(`No reviewed Mufradat fixture for ${id}`)
  return MufradatEntrySchema.parse({ ...reviewed, ...overrides })
}
