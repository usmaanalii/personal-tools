import { expect, it } from 'vitest'
import { buildLaneEntry } from './test-utils/lane-entry'
import { getLaneEvidence } from './lane-reading'

function evidence(
  lemma: string,
  headword: string,
  partOfSpeech = 'Noun',
  root: string | null = null,
  form = '',
  number = '',
) {
  const entry = buildLaneEntry('n1', {
    headword,
    root: root ?? '',
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [
          { text: number, lang: null, emphasis: false },
          { text: headword, lang: 'ar', emphasis: false },
        ],
      },
    ],
  })
  const features = form ? [`Verb form ${form}`] : []

  return getLaneEvidence(entry, {
    kind: 'stem',
    arabic: lemma,
    lemma,
    root,
    partOfSpeech,
    features,
  })
}

it('recognises partial verb citations across Quranic pause marks and bare initial alif', () => {
  expect(evidence('أَنۢبَتَ', 'انبتهُ', 'Verb', 'نبت', 'IV', '4')).toBe('form')
  expect(evidence('أَلَّفَ', 'ٱلّف بَيْنَهُمْ', 'Verb', 'الف', 'II', '2')).toBe('form')
})

it('keeps conjugated verb headings in ت separate from reading matches', () => {
  expect(evidence('أَنزَلَ', 'أَنْزَلَتْ', 'Verb', 'نزل', 'IV', '4')).toBe('form')
  expect(evidence('أَشْرَكَ', 'أَشْرَكْتُهُ فِى الأَمْرِ', 'Verb', 'شرك', 'IV', '4')).toBe(
    'form',
  )
  expect(evidence('أَنزَلَ', 'أُنْزِلَتْ', 'Verb', 'نزل', 'IV', '4')).toBeUndefined()
})

it('keeps unvowelled citations as related forms and rejects contrary written vowels', () => {
  expect(evidence('ٱسْتَغْفَرَ', 'استغفر ٱللّٰهَ', 'Verb', 'غفر', 'X', '10')).toBe(
    'form',
  )
  expect(evidence('كَذَّبَ', 'كذّبه', 'Verb', 'كذب', 'II', '2')).toBe('form')
  expect(evidence('أَخَذَ', 'أُخِذَ', 'Verb', 'اخذ', '', '1')).toBeUndefined()
  expect(evidence('أَخَذَ', 'أَخْذٌ', 'Verb', 'اخذ', '', '1')).toBeUndefined()
})

it('recognises yāʾ at a verb boundary before an example phrase', () => {
  expect(evidence('أَوْحَىٰٓ', 'أَوْحَى إِلَيْهِ', 'Verb', 'وحي', 'IV', '4')).toBe(
    'reading',
  )
  expect(evidence('بَقِىَ', 'بَقِيَ', 'Verb', 'بقي', '', '1')).toBe('reading')
})

it('matches final yāʾ variants and weak verb citations', () => {
  expect(evidence('نَصْرَانِيّ', 'نَصْرَانِىٌّ', 'Proper noun', 'نصر')).toBe('reading')
  expect(evidence('أُنثَىٰ', 'أُنْثَي')).toBe('reading')
  expect(evidence('ٱتَّقَىٰ', 'اِتَّقى', 'Verb', 'وقي', 'VIII', '8')).toBe('reading')
  expect(evidence('جَرَيْ', 'جَرَى', 'Verb', 'جري', '', '1')).toBe('reading')
})

it('retains Lane noun headings used as time and location adverbs', () => {
  expect(evidence('بَيْن', 'بَيْنٌ', 'Location adverb')).toBe('reading')
  expect(evidence('يَوْم', 'يَوْمٌ', 'Time adverb')).toBe('reading')
})

it('rejects nunated nouns for particles and prepositions', () => {
  expect(evidence('إِن', 'إِنٌ', 'Conditional particle')).toBeUndefined()
  expect(evidence('عَن', 'عَنٍ', 'Preposition')).toBeUndefined()
  expect(evidence('عَن', 'عَنْ', 'Preposition')).toBe('reading')
})

it('requires exact roots on names and permits a printed dagger alif after doubled lam', () => {
  expect(evidence('ٱللَّه', 'اللّٰهُ', 'Proper noun', 'اله')).toBe('reading')
  expect(evidence('مُوسَىٰ', 'مُوسَى', 'Proper noun')).toBeUndefined()
  expect(evidence('هُود', 'هُودٌ', 'Proper noun')).toBeUndefined()
})

it('reads article-prefixed nominal headings without stripping articles from proper names', () => {
  expect(evidence('أَرْض', 'الأَرْضُ')).toBe('reading')
  expect(evidence('رَّحْمَٰن', 'الرَّحْمٰنُ', 'Adjective')).toBe('reading')
  expect(evidence('رُوم', 'الرُّومُ', 'Proper noun', 'روم')).toBeUndefined()
})

it('allows initial assimilation without dropping a medial doubled consonant', () => {
  expect(evidence('نَّاس', 'نَاسٌ')).toBe('reading')
  expect(evidence('رَّحِيم', 'رَحِيمُ')).toBe('reading')
  expect(evidence('عَلَّمَ', 'عَلَمَ', 'Verb', 'علم', 'II', '2')).toBeUndefined()
})

it('matches initial madda and medial Quranic length marks while retaining hamza', () => {
  expect(evidence('ءَامَنَ', 'آمَنَ', 'Verb', 'امن', 'IV', '4')).toBe('reading')
  expect(evidence('جَآءَ', 'جَآءَ', 'Verb', 'جيا', '', '1')).toBe('reading')
  expect(evidence('ءَايَة', 'آيَةٌ')).toBe('reading')
  expect(evidence('ءَايَة', 'ايَةٌ')).toBeUndefined()
})

it('matches verb citations with an attached object or an example phrase', () => {
  expect(evidence('عَلِمَ', 'عَلِمَهُ', 'Verb', 'علم', '', '1')).toBe('reading')
  expect(evidence('كَفَرَ', 'كَفَرَ الشَّىْءَ', 'Verb', 'كفر', '', '1')).toBe('reading')
  expect(evidence('هَدَى', 'هَدَاهُ', 'Verb', 'هدي', '', '1')).toBe('reading')
  expect(evidence('عِلْم', 'عِلْمُهُ')).toBeUndefined()
})

it('rejects qāla under قيل when the verb root is قول', () => {
  const entry = buildLaneEntry('n42933', {
    headword: 'قَالَ',
    root: 'قيل',
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [{ text: '1', lang: null, emphasis: false }],
      },
    ],
  })

  const result = getLaneEvidence(entry, {
    kind: 'stem',
    arabic: 'يَقُولُ',
    lemma: 'قَالَ',
    root: 'قول',
    partOfSpeech: 'Verb',
    features: [],
  })

  expect(result).toBeUndefined()
})

it('separates numbered verb forms from nouns even with identical letters', () => {
  expect(evidence('حَلَفْ', 'حَلَفٌ', 'Verb', 'حلف')).toBeUndefined()
  expect(evidence('حَقّ', 'حَقَّ', 'Noun', 'حق', '', '1')).toBeUndefined()
  expect(evidence('قَالَ', 'قَالَ', 'Verb', 'قول', '', '1')).toBe('reading')
  expect(evidence('قَالَ', 'قَالَ', 'Verb', 'قول', 'IV', '1')).toBeUndefined()
})

it('equates dagger alif with long ā without shortening companions to أَصْحَبُ', () => {
  expect(evidence('ذَٰلِك', 'ذٰلِكَ')).toBe('reading')
  expect(evidence('عَلَىٰ', 'عَلَى')).toBe('reading')
  expect(evidence('أَصْحَٰب', 'أَصْحَبُ')).toBeUndefined()
})

it('accepts final short vowels on particles but preserves conflicting vowels', () => {
  expect(evidence('إِنّ', 'إِنَّ', 'Accusative particle')).toBe('reading')
  expect(evidence('إِنّ', 'أَنَّ', 'Accusative particle')).toBeUndefined()
  expect(evidence('مِنَ', 'مِنُ', 'Preposition')).toBeUndefined()
})

it('matches nunated doubled nouns without dropping the shadda', () => {
  expect(evidence('رَبّ', 'رَبٌّ')).toBe('reading')
  expect(evidence('رَبّ', 'رَبٌ')).toBeUndefined()
})
