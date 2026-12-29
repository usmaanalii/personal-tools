const sounds = new Map(
  [...'بتثجحخدذرزسشصضطظعغفقكلمنهويَُِ'].map((letter, index) => [
    letter,
    'btṯjḥḫdḏrzsšṣḍṭẓ‘ġfqklmnhwyaui'.charAt(index),
  ]),
)

export function getReading(lemma: string) {
  const stem = lemma
    .normalize()
    .replace(/^ءَا/u, 'آ')
    .replace(/^ٱلَّ/, 'alla')
    .replace(/^ٱ/, 'i')
    .replace(/^[أإ]/, '')
    .replace(/^آ/, 'ā')
    .replaceAll('آ', 'ا')
    .replaceAll('ٓ', '')
    .replace(/[ءؤئأإ]/gu, '’')
    .replace(/ِى$/, 'ī')
    .replace(/^(.)([َُِ]?)ّ/u, '$1$2')
    .replace(/(.)([ًَُِ]?)ّ/gu, '$1$1$2')
    .replaceAll('ْ', '')
    .replace(/ًى$/, 'an')
    .replace(/َ(?:ىٰ?|ا|ٰ)/gu, 'ā')
    .replace(/ِي(?![َُِ])/gu, 'ī')
    .replace(/ُو(?![َُِ])/gu, 'ū')
    .replace(/َي(?![َُِي])/gu, 'ai')
    .replace(/َو(?![َُِā])/gu, 'au')
    .replace(/ة$/, '')

  return [...stem].map((letter) => sounds.get(letter) ?? letter).join('')
}
