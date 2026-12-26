import { readFile } from 'node:fs/promises'
import { VocabularyOccurrenceSchema } from '@scratch-pages/api-contracts/quran-vocabulary'
import type { importCorpus } from 'edge-functions/quran-reader/corpus'
import { sha256 } from 'edge-functions/quran-reader/assets/source'
import { normalizeArabic } from './identity.ts'

export const mushafRevision = '509df641b97e5a570209cf0d2288594fe9decab2'
export const orderedMushafPageDigestsSha256 =
  'f881d578c194160f33b60e725f341b91778692c6e85546d48fa5079bbb561cfe'
const mushafDirectory = new URL('../../public/qul/', import.meta.url)
type PageToken = { ref: string | null; text: string }
type Page = { page: number; lines: { tokens?: PageToken[] }[] }

export async function readMushaf() {
  const words = new Map<string, string>()
  const wordCountsByVerse = new Map<string, number>()
  const digests: Buffer[] = []
  for (let number = 1; number <= 604; number++) {
    const bytes = await readFile(new URL(`p${number}.json`, mushafDirectory))
    digests.push(Buffer.from(sha256(bytes), 'hex'))
    const page: Page = JSON.parse(bytes.toString('utf8'))
    if (page.page !== number)
      throw new Error(`Unexpected Mushaf page ${number}`)
    for (const { tokens = [] } of page.lines) {
      for (const { ref, text } of tokens) {
        if (ref === null) continue
        const occurrence = VocabularyOccurrenceSchema.parse(ref)
        const verse = getVerseReference(occurrence)
        const position = (wordCountsByVerse.get(verse) ?? 0) + 1
        if (words.has(occurrence) || occurrence !== `${verse}:${position}`) {
          throw new Error(`Unexpected Mushaf occurrence ${occurrence}`)
        }
        words.set(occurrence, text)
        wordCountsByVerse.set(verse, position)
      }
    }
  }
  if (
    sha256(Buffer.concat(digests)) !== orderedMushafPageDigestsSha256 ||
    words.size !== 77432 ||
    wordCountsByVerse.size !== 6236
  ) {
    throw new Error('Mushaf source differs from the pinned QUL edition')
  }
  return { words, wordCountsByVerse }
}

const getVerseReference = (ref: string) => ref.slice(0, ref.lastIndexOf(':'))

function getCorpusAlignment(
  normalizedMushafSpelling: string,
  corpusSpelling: string | undefined,
  wordCountsMatch: boolean,
) {
  if (corpusSpelling === undefined) return 'missing'
  if (!wordCountsMatch) return 'segmentation_mismatch'
  if (normalizeArabic(corpusSpelling) !== normalizedMushafSpelling)
    return 'spelling_mismatch'

  return 'verified'
}

export function alignMushafToCorpus(
  mushaf: Awaited<ReturnType<typeof readMushaf>>,
  corpus: ReturnType<typeof importCorpus>,
) {
  const corpusWords = new Map(
    Object.values(corpus.chapters).flatMap(({ words }) =>
      Object.entries(words),
    ),
  )
  const corpusWordCountsByVerse = new Map<string, number>()
  for (const ref of corpusWords.keys()) {
    const verse = getVerseReference(ref)
    corpusWordCountsByVerse.set(
      verse,
      (corpusWordCountsByVerse.get(verse) ?? 0) + 1,
    )
  }

  return [...mushaf.words].map(([occurrence, sourceText]) => {
    const normalizedMushafSpelling = normalizeArabic(sourceText)
    const morphology = corpusWords.get(occurrence)
    const verse = getVerseReference(occurrence)
    const alignment = getCorpusAlignment(
      normalizedMushafSpelling,
      morphology?.arabic,
      corpusWordCountsByVerse.get(verse) ===
        mushaf.wordCountsByVerse.get(verse),
    )

    return {
      occurrence,
      sourceText,
      baseline: normalizedMushafSpelling,
      morphology,
      alignment,
    }
  })
}
