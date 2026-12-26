/// <reference lib="es2024.promise" />
import { WordGrammarSchema } from '@scratch-pages/api-contracts/quran'
import { importCorpus } from 'edge-functions/quran-reader/corpus'

function buildGrammarChapter() {
  const chapter = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  if (!chapter) throw new Error('Expected Al-Fatihah morphology fixture')
  return chapter
}

export function buildGrammarFixture() {
  return WordGrammarSchema.parse({
    status: 'available',
    segments: buildGrammarChapter().words['1:1:1']?.segments,
  })
}
