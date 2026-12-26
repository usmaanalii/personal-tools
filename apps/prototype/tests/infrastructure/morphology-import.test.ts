import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import { lookupMorphology } from 'edge-functions/quran-reader/morphology-data'

// Verbatim v0.4 records from the pinned Reader archive.
const bismi = () =>
  '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN'

it('groups the prefixed bismi occurrence without losing source features', () => {
  const result = importCorpus(bismi())
  expect(result.chapters['1']?.words['1:1:1']).toEqual({
    arabic: 'بِسْمِ',
    segments: [
      {
        id: '1:1:1:1',
        form: 'bi',
        arabic: 'بِ',
        kind: 'prefix',
        partOfSpeech: 'Preposition',
        root: null,
        lemma: null,
        features: ['Preposition prefix'],
        rawFeatures: 'PREFIX|bi+',
      },
      {
        id: '1:1:1:2',
        form: 'somi',
        arabic: 'سْمِ',
        kind: 'stem',
        partOfSpeech: 'Noun',
        root: 'سمو',
        lemma: 'ٱسْم',
        features: ['Masculine', 'Genitive'],
        rawFeatures: 'STEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
      },
    ],
  })
})

it('keeps attached subject and object pronouns as ordered separate components', () => {
  const source =
    '(23:41:4:1)\tfa\tCONJ\tPREFIX|f:CONJ+\n(23:41:4:2)\tjaEalo\tV\tSTEM|POS:V|PERF|LEM:jaEala|ROOT:jEl|1P\n(23:41:4:3)\tna`\tPRON\tSUFFIX|PRON:1P\n(23:41:4:4)\thumo\tPRON\tSUFFIX|PRON:3MP'
  const word = importCorpus(source).chapters['23']?.words['23:41:4']
  expect(word?.arabic).toBe('فَجَعَلْنَٰهُمْ')
  expect(
    word?.segments.map((segment) => [
      segment.kind,
      segment.partOfSpeech,
      segment.features,
    ]),
  ).toEqual([
    ['prefix', 'Conjunction', ['Conjunction prefix']],
    ['stem', 'Verb', ['Perfect', 'First person, plural']],
    ['suffix', 'Personal pronoun', ['First person, plural']],
    ['suffix', 'Personal pronoun', ['Third person, masculine, plural']],
  ])
})

it('imports the complete pinned corpus with Arabic conversion and readable annotation labels', () => {
  const source = execFileSync(
    'unzip',
    [
      '-p',
      fileURLToPath(
        new URL(
          '../../../../supabase/functions/quran-reader/assets/data/quran/source/quranic-corpus-morphology-0.4.zip',
          import.meta.url,
        ),
      ),
    ],
    { maxBuffer: 10_000_000 },
  ).toString()
  const result = importCorpus(source)
  const segments = Object.values(result.chapters).flatMap((chapter) =>
    Object.values(chapter.words).flatMap((word) => word.segments),
  )
  expect(Object.keys(result.chapters)).toHaveLength(114)
  expect(segments).toHaveLength(
    source.split(/\r?\n/).filter((line) => line.startsWith('(')).length,
  )
  expect(
    segments.filter((segment) =>
      /[A-Za-z`{}]/.test(
        [segment.arabic, segment.root, segment.lemma].join(''),
      ),
    ).length,
  ).toBe(0)
  expect(
    segments.filter((segment) => /^[A-Z]+$/.test(segment.partOfSpeech)).length,
  ).toBe(0)
  expect(
    segments
      .flatMap((segment) => segment.features)
      .filter((feature) => /^(Prefixed |Corpus feature:)/.test(feature)),
  ).toEqual([])
  expect(result.chapters['2']?.words['2:13:9']?.segments[0]).toMatchObject({
    features: ['Interrogative particle prefix'],
    rawFeatures: 'PREFIX|A:INTG+',
  })
  expect(
    segments.filter(
      (segment) =>
        segment.features.length !==
        segment.rawFeatures
          .split('|')
          .filter(
            (token) => !/^(PREFIX|STEM|SUFFIX|POS:|ROOT:|LEM:|SP:)/.test(token),
          ).length,
    ).length,
  ).toBe(0)
})

it.each([
  {
    reason: 'duplicate segment numbers',
    source: `${bismi()}\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N`,
    error: /Ambiguous segment order/,
  },
  {
    reason: 'segment numbers starting at two',
    source: '(1:1:1:2)\tsomi\tN\tSTEM|POS:N',
    error: /Ambiguous segment order/,
  },
  {
    reason: 'a chapter number below one',
    source: '(0:1:1:1)\tbi\tP\tPREFIX|bi+',
    error: /Invalid corpus location/,
  },
  {
    reason: 'a chapter number above 114',
    source: '(115:1:1:1)\tbi\tP\tPREFIX|bi+',
    error: /Invalid corpus location/,
  },
  {
    reason: 'a verse number below one',
    source: '(1:0:1:1)\tbi\tP\tPREFIX|bi+',
    error: /Invalid corpus location/,
  },
  {
    reason: 'a verse number above 286',
    source: '(1:287:1:1)\tbi\tP\tPREFIX|bi+',
    error: /Invalid corpus location/,
  },
  {
    reason: 'a word position below one',
    source: '(1:1:0:1)\tbi\tP\tPREFIX|bi+',
    error: /Invalid corpus location/,
  },
  {
    reason: 'an unknown Buckwalter character',
    source: '(1:1:1:1)\t?\tP\tSTEM|POS:P',
    error: /Unknown Buckwalter character/,
  },
  {
    reason: 'an unknown part of speech',
    source: '(1:1:1:1)\tbi\tUNKNOWN\tSTEM|POS:P',
    error: /Invalid corpus record/,
  },
  {
    reason: 'a missing segment role',
    source: '(1:1:1:1)\tbi\tP\tPOS:P',
    error: /Invalid segment role/,
  },
  {
    reason: 'a record with missing columns',
    source: '(1:1:1:1)\tbi\tP',
    error: /Invalid corpus record/,
  },
  {
    reason: 'an invalid location format',
    source: 'not a corpus record',
    error: /Invalid corpus record/,
  },
  { reason: 'an empty corpus', source: '', error: /No corpus records/ },
])('rejects $reason', ({ source, error }) => {
  expect(() => importCorpus(source)).toThrow(error)
})

it('reports verified occurrences separately from corpus coverage and preserves the original notices', () => {
  const notices = '# Corpus notice\r\n# Tanzil notice\r\n\r\n'
  const result = importCorpus(
    `${notices}LOCATION\tFORM\tTAG\tFEATURES\r\n${bismi()}`,
    [
      { chapter: 1, verse: 1, position: 1, arabic: 'بِسْـمِ' },
      { chapter: 1, verse: 1, position: 2, arabic: 'ٱللَّهِ' },
    ],
  )
  expect(result.chapters['1']?.notices).toBe(notices)
  expect(result.report).toEqual({
    corpusChapters: 1,
    corpusWords: 1,
    corpusSegments: 2,
    referenceOccurrences: 2,
    alignedOccurrences: 1,
    missingOccurrences: ['1:1:2'],
    mismatchedOccurrences: [],
    ambiguousOccurrences: [],
    unverifiedCorpusOccurrences: 0,
    referenceChapters: [1],
    normalization: 'NFC; presentation tatweel removed. No fuzzy matching.',
  })
})

it('does not count ambiguous or mismatched references as aligned', () => {
  const source = bismi()
  const ambiguousReferences = [
    { chapter: 1, verse: 1, position: 1, arabic: 'بِسْمِ' },
    { chapter: 1, verse: 1, position: 1, arabic: 'بِسْمِ' },
    { chapter: 1, verse: 1, position: 1, arabic: 'بسم' },
  ]
  const mismatchedReference = {
    chapter: 1,
    verse: 1,
    position: 1,
    arabic: 'بسم',
  }

  const ambiguous = importCorpus(source, ambiguousReferences)
  const mismatched = importCorpus(source, [mismatchedReference])

  expect(ambiguous.report).toMatchObject({
    alignedOccurrences: 0,
    ambiguousOccurrences: ['1:1:1'],
    unverifiedCorpusOccurrences: 1,
  })
  expect(ambiguous.chapters['1']?.words['1:1:1']).toBeUndefined()
  expect(mismatched.report).toMatchObject({
    alignedOccurrences: 0,
    mismatchedOccurrences: ['1:1:1'],
    unverifiedCorpusOccurrences: 1,
  })
})

it('keeps repeated particle occurrences separate and leaves the root unset', () => {
  const result = importCorpus(
    '(112:4:1:1)\twa\tCONJ\tPREFIX|w:CONJ+\n(112:4:1:2)\tlamo\tNEG\tSTEM|POS:NEG|LEM:lam\n(112:3:1:1)\tlamo\tNEG\tSTEM|POS:NEG|LEM:lam',
  )
  const chapter = result.chapters['112']
  if (!chapter) throw new Error('Expected chapter 112')
  expect(
    lookupMorphology(chapter, {
      chapter: 112,
      verse: 3,
      position: 1,
      arabic: 'لَمْ',
    })?.segments[0]?.root,
  ).toBeNull()
  expect(
    lookupMorphology(chapter, {
      chapter: 112,
      verse: 4,
      position: 1,
      arabic: 'وَلَمْ',
    })?.segments.map((segment) => segment.id),
  ).toEqual(['112:4:1:1', '112:4:1:2'])
  expect(
    lookupMorphology(chapter, {
      chapter: 112,
      verse: 4,
      position: 1,
      arabic: 'لَمْ',
    }),
  ).toBeNull()
  expect(
    lookupMorphology(chapter, {
      chapter: 111,
      verse: 4,
      position: 1,
      arabic: 'وَلَمْ',
    }),
  ).toBeNull()
  expect(
    lookupMorphology(chapter, {
      chapter: 112,
      verse: 4,
      position: 2,
      arabic: 'وَلَمْ',
    }),
  ).toBeNull()
})
