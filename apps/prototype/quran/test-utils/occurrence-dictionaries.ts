import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildMufradatEntry } from '../mufradat-fixtures.test-data'
import { buildLaneEntry } from './lane-entry'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import { WordOccurrenceResponseSchema } from '@scratch-pages/api-contracts/quran-word-details'

export const occurrence =
  '*/functions/v1/quran-reader/v3/chapters/1/verses/1/words/1'

export function buildGrammarResponse(word = buildWord()) {
  return WordOccurrenceResponseSchema.parse({
    word,
    translation: {
      source: 'Quran Foundation',
      language: 'en',
      status: 'available',
      meaning: word.meaning,
    },
    grammar: {
      source: 'Quranic Arabic Corpus 0.4',
      result: word.grammar ?? buildGrammarFixture(),
    },
  })
}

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
    ...buildGrammarResponse(),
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
  const { word, translation, grammar, lane, mufradat } = buildDictionaries()
  const missing = { status: 'missing', lookup: 0, lookups: lane.lookups }

  return {
    word,
    translation,
    grammar,
    lane: { ...missing, source: lane.source },
    mufradat: { ...missing, source: mufradat.source },
  }
}
