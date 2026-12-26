import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildMufradatEntry } from '../mufradat-fixtures.test-data'
import { buildLaneEntry } from './lane-entry'

export const occurrence =
  '*/functions/v1/quran-reader/v3/chapters/1/verses/1/words/1'

export function buildDictionaries() {
  const page = {
    status: 'available',
    lookups: [{ root: 'سمو', lemma: 'ٱسْم' }],
    lookup: 0,
    revision: 'a'.repeat(64),
    match: { kind: 'root', key: 'سمو' },
    total: 1,
    nextCursor: null,
  }

  return {
    word: buildWord(),
    translation: {
      source: 'Quran Foundation',
      language: 'en',
      status: 'available',
      meaning: 'In (the) name',
    },
    lane: {
      ...page,
      source: 'Lane’s Arabic-English Lexicon',
      items: [buildLaneEntry()],
    },
    mufradat: {
      ...page,
      source: 'Al-Mufradāt (OpenITI)',
      items: [buildMufradatEntry('jk-l7446')],
    },
  }
}

export function buildNoMatch() {
  const { word, translation, lane, mufradat } = buildDictionaries()
  const missing = { status: 'missing', lookup: 0, lookups: lane.lookups }

  return {
    word,
    translation,
    lane: { ...missing, source: lane.source },
    mufradat: { ...missing, source: mufradat.source },
  }
}
