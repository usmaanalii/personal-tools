import type { WordReference } from '../src/features/mushaf/mushaf-source'

type Occurrence = {
  readonly page: number
  readonly line?: number
  readonly word: WordReference
  readonly passage: string
}

export type StudyEntry = {
  readonly id: string
  readonly title: string
  readonly occurrence?: Occurrence
  readonly answer?: string
  readonly searchTerms?: readonly string[]
  readonly parentId?: string
}

export const comparisonEntry = {
  id: 'two-openings',
  title: 'ما الفرق بين بداية الآيتين؟',
  occurrence: {
    page: 320,
    line: 6,
    word: '20:118:1',
    passage: 'Ṭā Hā 118–119',
  },
  answer:
    'The first aayah opens with the expression إِنَّ لَكَ before mentioning hunger and being unclothed. The next opens with وَأَنَّكَ before mentioning thirst and exposure to the sun. Both have فِيهَا وَلَا later in the line. For recall, use the opening to choose between the two pairs, then check which pair follows.',
} satisfies StudyEntry

export const correctedPassage = {
  remembered: { passage: 'Maryam', term: 'هضما' },
  confirmed: { passage: 'Ṭā Hā 111–112', term: 'هَضۡمٗا' },
}

export const importedEntry = {
  id: 'corrected-passage',
  title: 'أين وردت كلمة هضمًا؟',
  occurrence: {
    page: 319,
    line: 14,
    word: '20:112:11',
    passage: correctedPassage.confirmed.passage,
  },
  answer:
    'The word is at the end of Ṭā Hā 112. The earlier aayah gives the preceding context.',
  searchTerms: [
    correctedPassage.remembered.passage,
    correctedPassage.remembered.term,
  ],
} satisfies StudyEntry

export const recallEntry = {
  id: 'maryam-transition',
  title: 'ما بداية الآية التالية؟',
  occurrence: { page: 310, line: 2, word: '19:66:1', passage: 'Maryam 65–66' },
  answer: 'After سَمِيّٗا, recall the opening وَيَقُولُ ٱلۡإِنسَٰنُ.',
} satisfies StudyEntry

export const studyEntries: readonly StudyEntry[] = [
  comparisonEntry,
  {
    id: 'luqman',
    title: 'بم بدأ لقمان وصيته؟',
    occurrence: { page: 412, line: 3, word: '31:13:7', passage: 'Luqmān 13' },
    answer:
      'The address to his son precedes the instruction. Start recall from يَٰبُنَيَّ.',
    searchTerms: ['Luqman', 'advice', 'وصية'],
  },
  {
    id: 'fat-h',
    title: 'كيف تبدأ سورة الفتح؟',
    occurrence: { page: 511, line: 3, word: '48:1:1', passage: 'Al-Fatḥ 1' },
    answer: 'Use the opening expression to recall the beginning of the Surah.',
  },
  {
    id: 'fat-h-follow-up',
    title: 'ما الكلمة بعد مبينًا؟',
    occurrence: { page: 511, line: 3, word: '48:2:1', passage: 'Al-Fatḥ 2' },
    answer: 'The next aayah begins لِّيَغۡفِرَ.',
    parentId: 'fat-h',
  },
  recallEntry,
  {
    id: 'unanswered',
    title: 'ما خاتمة الآية؟',
    occurrence: { page: 320, line: 7, word: '20:119:6', passage: 'Ṭā Hā 119' },
  },
]

export const comparisonPhrases = [
  { aayah: '١١٨', shape: '○', opening: 'إِنَّ لَكَ', next: 'أَلَّا تَجُوعَ' },
  { aayah: '١١٩', shape: '△', opening: 'وَأَنَّكَ', next: 'لَا تَظۡمَؤُاْ' },
]

export const recallSequence = ['سَمِيّٗا', 'وَيَقُولُ', 'ٱلۡإِنسَٰنُ']
export const mistakeDates = ['2026-12-03', '2026-12-10']
