import { expect, it } from 'vitest'
import { getHeadwords } from './hans-wehr-reading'

it('does not equate a bare proper name with an article-prefixed collective', () => {
  const lemma = 'هُود'
  const stem = {
    arabic: 'هُودًا',
    partOfSpeech: 'Proper noun',
    features: [],
    lemma,
    root: 'هود',
  }
  const entry = { id: 1, word: 'الهود', definition: 'الهود al-hūd the Jews' }

  const result = getHeadwords(
    [{ ...entry, match: 'root' }],
    lemma,
    { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
    stem.root,
  )

  expect(result.matches).toEqual([])
})

it('links a passive lemma to its active citation form only with a passive tag', () => {
  const lemma = 'ذُكِّرَ'
  const root = 'ذكر'
  const definition = 'II (ذَكَّرَ) to remind'
  const lookup = (features: string[]) =>
    getHeadwords(
      [{ id: 1, word: root, definition, match: 'root' }],
      lemma,
      {
        status: 'available',
        segments: [
          {
            kind: 'stem',
            arabic: lemma,
            partOfSpeech: 'Verb',
            lemma,
            root,
            features,
          },
        ],
      },
      root,
    )

  const passive = lookup(['Verb form II', 'Passive'])
  const unspecified = lookup(['Verb form II'])

  expect(passive.sections.map(({ word }) => word)).toEqual(['ذَكَّرَ'])
  expect(unspecified.sections).toEqual([])
})

it('reads the pronunciation after a collective noun marker', () => {
  const definition = 'جن (coll.) jinn, demons'

  const result = getHeadwords(
    [{ id: 1, match: 'headword', word: 'جن', definition }],
    'جِنّ',
  )

  expect(result.matches).toEqual([{ id: 1, reading: 'jinn' }])
})

it('keeps both related spellings available when a noun competes with a preposition ending in a', () => {
  const lemma = 'دُون'
  const stem = {
    arabic: 'دُونِ',
    partOfSpeech: 'Noun',
    features: [],
    lemma,
    root: 'دون',
  }
  const entries = [
    { id: 1, word: 'دون', definition: 'دون dūn low' },
    { id: 2, word: 'دون', definition: 'دون dūna (prep.) below' },
  ]

  const result = getHeadwords(
    entries.map((entry) => ({ ...entry, match: 'headword' })),
    lemma,
    { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
    stem.root,
  )

  expect(result.matches).toEqual([])
  expect(result.primary.map(({ id }) => id)).toEqual([1, 2])
})

it.each([
  ['رَّضِىَ', 'رضي', 'raḍiya'],
  ['سَوَآء', 'سواء', 'sawā’'],
  ['ءَال', 'آل', 'āl'],
  ['مُّسَمًّى', 'مسمى', 'musamman'],
])(
  'recognises the long vowel or doubled consonant in %s',
  (lemma, word, reading) => {
    const definition = `${word} ${reading} definition`

    const result = getHeadwords(
      [{ id: 1, word, definition, match: 'headword' }],
      lemma,
    )

    expect(result.matches).toEqual([{ id: 1, reading }])
  },
)

it('keeps the proper name reading ahead of plural-marked common nouns for مُوسَىٰ', () => {
  const lemma = 'مُوسَىٰ'
  const stem = {
    arabic: lemma,
    partOfSpeech: 'Proper noun',
    features: [],
    lemma,
    root: null,
  }

  const result = getHeadwords(
    [
      {
        id: 1,
        match: 'headword',
        word: 'موسى',
        definition: 'موسى mūsā f., pl. مواس razor',
      },
      {
        id: 2,
        match: 'headword',
        word: 'موسى',
        definition: 'موسى mūsā Moses │ سمك موسى',
      },
    ],
    lemma,
    { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
  )

  expect(result.matches).toEqual([{ id: 2, reading: 'mūsā' }])
})

it.each([
  ['رَّحْمَٰن', 'الرحمن', 'ar-raḥmān', 'رحم'],
  ['قُرْءَان', 'القرآن', 'al-qur’ān', 'قرا'],
  ['صَّٰلِحَٰت', 'الصالحات', 'aṣ-ṣāliḥāt', 'صلح'],
])(
  'matches the article on %s only with a compatible printed reading in %s',
  (lemma, word, reading, root) => {
    const stem = {
      arabic: lemma,
      partOfSpeech: 'Noun',
      features: [],
      lemma,
      root,
    }

    const result = getHeadwords(
      [
        {
          id: 1,
          match: 'root',
          word,
          definition: `${word} ${reading} definition`,
        },
        {
          id: 2,
          match: 'root',
          word,
          definition: `${word} al-kātib different reading`,
        },
      ],
      lemma,
      { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
      root,
    )

    expect(result.matches).toEqual([{ id: 1, reading }])
  },
)

it('does not promote a passive verb for the noun سِيمَٰ', () => {
  const lemma = 'سِيمَٰ'
  const stem = {
    arabic: lemma,
    partOfSpeech: 'Noun',
    features: [],
    lemma,
    root: 'سوم',
  }
  const definition = 'سيم sīmā (pass.) and VII (اِنْسَيَمَ) to be consecrated'

  const result = getHeadwords(
    [{ id: 1, match: 'headword', word: 'سيم', definition }],
    lemma,
    { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
    stem.root,
  )

  expect(result.matches).toEqual([])
  expect(result.primary).toEqual([])
})

it.each([
  ['أَيُّهَا', 'ايها', 'ayyuhā'],
  ['بَيِّنَة', 'بينة', 'bayyina'],
  ['سَأَلَ', 'سأل', 'sa’ala'],
  ['قَضَىٰٓ', 'قضى', 'qaḍā'],
  ['سُوٓء', 'سوء', 'sū’'],
  ['رَّضِىَ', 'رضي', 'raḍiya'],
])(
  'preserves medial hamza, doubled yāʾ and long vowels in %s',
  (lemma, word, reading) => {
    const definition = `${word} ${reading} definition`

    const result = getHeadwords(
      [{ id: 1, match: 'headword', word, definition }],
      lemma,
    )

    expect(result.matches).toEqual([{ id: 1, reading }])
  },
)

it('recognises a printed headword variant inside a returned root entry', () => {
  const result = getHeadwords(
    [
      {
        id: 1,
        match: 'root',
        word: 'اله',
        definition: 'اله, الاه ilāh pl. آلهة',
      },
    ],
    'إِلَٰه',
  )

  expect(result.matches).toEqual([{ id: 1, reading: 'ilāh' }])
})

it.each([
  ['جَهَنَّم', 'جهنم', 'جهنم jahannam2 (f.) hell', 'jahannam'],
  ['إِلَٰه', 'اله', 'اله, الاه ilāh pl. آلهة', 'ilāh'],
])(
  'reads %s through a printed variant or superscript marker',
  (lemma, word, definition, reading) => {
    const result = getHeadwords(
      [{ id: 1, match: 'headword', word, definition }],
      lemma,
    )

    expect(result.matches).toEqual([{ id: 1, reading }])
  },
)

it('prefers the explicitly interrogative reading over the shorter noun for كَيْفَ', () => {
  const lemma = 'كَيْف'
  const stem = {
    arabic: 'كَيْفَ',
    partOfSpeech: 'Interrogative particle',
    features: [],
    lemma,
    root: null,
  }

  const result = getHeadwords(
    [
      { id: 1, match: 'headword', word: 'كيف', definition: 'كيف kaif state' },
      {
        id: 2,
        match: 'headword',
        word: 'كيف',
        definition: 'كيف kaifa (interrogative particle) how?',
      },
    ],
    lemma,
    { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
  )

  expect(result.matches).toEqual([{ id: 2, reading: 'kaifa' }])
})

it.each([
  ['امن', 'IV', 'ءَامَنَ', 'آمَنَ'],
  ['رود', 'IV', 'أَرَادَ', 'أَرْوَدَ'],
  ['طوع', 'X', 'ٱسْتَطَاعَ', 'اِسْتَطْوَعَ'],
  ['تبع', 'VIII', 'ٱتَّبَعَ', 'اِتْتَبَعَ'],
  ['لقي', 'IV', 'أَلْقَىٰٓ', 'أَلْقَيَ'],
  ['قتل', 'III', 'قَٰتَلَ', 'قَاتَلَ'],
  ['نبا', 'II', 'نَبَّأَ', 'نَبَّاَ'],
])(
  'finds the verb under %s in Form %s for %s',
  (root, form, lemma, printed) => {
    const stem = {
      lemma,
      root,
      arabic: lemma,
      partOfSpeech: 'Verb',
      features: [`Verb form ${form}`],
    }
    const definition = `${form} (${printed}) first meaning IX (${printed}) different form`

    const result = getHeadwords(
      [{ id: 1, match: 'root', word: root, definition }],
      lemma,
      { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
      root,
    )

    expect(result.sections.map(({ definition }) => definition)).toEqual([
      'first meaning',
    ])
  },
)

it('matches the pronounced ending of a particle without promoting a homographic verb', () => {
  const lemma = 'أَنّ'
  const stem = {
    arabic: 'أَنَّ',
    partOfSpeech: 'Accusative particle',
    features: [],
    lemma,
    root: null,
  }

  const result = getHeadwords(
    [
      {
        id: 1,
        match: 'headword',
        word: 'ان',
        definition: 'ان anna i (anīn) to groan',
      },
      {
        id: 2,
        match: 'headword',
        word: 'ان',
        definition: 'ان anna (conj.) that',
      },
    ],
    lemma,
    { status: 'available', segments: [{ ...stem, kind: 'stem' }] },
  )

  expect(result.matches).toEqual([{ id: 2, reading: 'anna' }])
})

it.each([
  ['مُؤْمِن', 'مؤمن', 'mu’min'],
  ['خَلَقَ', 'خلق', 'kalaqa'],
  ['خَيْر', 'خير', 'kair'],
  ['آخِر', 'آخر', 'āḳir'],
  ['غَيْر', 'غير', 'gair'],
  ['جَنَّة', 'جنة', 'ǧanna'],
])(
  'recognises the dictionary transcription of %s under %s',
  (lemma, word, reading) => {
    const definition = `${word} ${reading} definition`

    const result = getHeadwords(
      [{ id: 1, word, definition, match: 'headword' }],
      lemma,
    )

    expect(result.matches).toEqual([{ id: 1, reading }])
  },
)

it('keeps an English preposition as spelling evidence only', () => {
  const entry = { id: 1, word: 'ان', definition: 'ان in the phrase' }

  const result = getHeadwords([{ ...entry, match: 'headword' }], 'إِن')

  expect(result.matches).toEqual([])
  expect(result.primary).toEqual([expect.objectContaining(entry)])
})

it.each([
  ['قَالَ', 'قال', 'قيل (قال) qāla i to say', 'qāla'],
  ['عَذَاب', 'عذاب', 'عذاب ‘adāb pain', '‘adāb'],
  ['سَمَآء', 'سماء', 'سماء samā’ sky', 'samā’'],
  ['ثُمَّ', 'ثم', 'ثم tumma then', 'tumma'],
  ['ٱلَّذِى', 'الذى', 'الذى alladī who', 'alladī'],
  ['إِن', 'ان', 'ان an (conj.) that; -- in 1. (conj.) if', 'in'],
])(
  'recognises the printed variant for %s in %s',
  (lemma, word, definition, reading) => {
    const result = getHeadwords(
      [{ id: 1, word, definition, match: 'headword' }],
      lemma,
    )

    expect(result.matches).toEqual([{ id: 1, reading }])
  },
)

it.each([
  ['كِتَٰب', 'كتاب', 'kitāb'],
  ['رَّحِيم', 'رحيم', 'raḥīm'],
  ['رَبّ', 'رب', 'rabb'],
  ['يَوْم', 'يوم', 'yaum'],
  ['عَلَىٰ', 'على', '‘alā'],
  ['هُدًى', 'هدى', 'hudan'],
  ['مُوسَىٰ', 'موسى', 'mūsā'],
  ['أَمَانَة', 'أمانة', 'amāna'],
  ['بَيْت', 'بيت', 'bait'],
])(
  'matches the vocalised lemma %s to its printed reading',
  (lemma, word, reading) => {
    const definition = `${word} ${reading} definition`

    const result = getHeadwords(
      [{ id: 1, word, definition, match: 'headword' }],
      lemma,
    )

    expect(result.matches).toEqual([{ id: 1, reading }])
  },
)
