import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'

type Availability = NonNullable<QuranWord['availability']>
type CapturedWord = readonly [
  arabic: string,
  corpus: Availability['corpus'],
  lane: Availability['lane'],
  mufradat: Availability['mufradat'],
]

// Al-Baqarah 2:20, captured from the hosted Quran v13 verses API on 13 November 2026.
export const denseVerseWords: readonly CapturedWord[] = [
  ['يَكَادُ', 'lexical', 'indexed', 'missing'],
  ['ٱلْبَرْقُ', 'lexical', 'multiple', 'indexed'],
  ['يَخْطَفُ', 'lexical', 'multiple', 'missing'],
  ['أَبْصَـٰرَهُمْ ۖ', 'missing', 'unknown', 'unknown'],
  ['كُلَّمَآ', 'lexical', 'missing', 'missing'],
  ['أَضَآءَ', 'lexical', 'missing', 'missing'],
  ['لَهُم', 'grammar_only', 'missing', 'missing'],
  ['مَّشَوْا۟', 'lexical', 'missing', 'missing'],
  ['فِيهِ', 'lexical', 'indexed', 'missing'],
  ['وَإِذَآ', 'lexical', 'multiple', 'missing'],
  ['أَظْلَمَ', 'lexical', 'multiple', 'missing'],
  ['عَلَيْهِمْ', 'lexical', 'missing', 'missing'],
  ['قَامُوا۟ ۚ', 'missing', 'unknown', 'unknown'],
  ['وَلَوْ', 'lexical', 'missing', 'missing'],
  ['شَآءَ', 'lexical', 'missing', 'missing'],
  ['ٱللَّهُ', 'lexical', 'indexed', 'indexed'],
  ['لَذَهَبَ', 'lexical', 'indexed', 'missing'],
  ['بِسَمْعِهِمْ', 'lexical', 'multiple', 'missing'],
  ['وَأَبْصَـٰرِهِمْ ۚ', 'missing', 'unknown', 'unknown'],
  ['إِنَّ', 'lexical', 'missing', 'missing'],
  ['ٱللَّهَ', 'lexical', 'indexed', 'indexed'],
  ['عَلَىٰ', 'lexical', 'missing', 'missing'],
  ['كُلِّ', 'lexical', 'missing', 'missing'],
  ['شَىْءٍۢ', 'missing', 'unknown', 'unknown'],
  ['قَدِيرٌۭ', 'missing', 'unknown', 'unknown'],
]
