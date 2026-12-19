import type { MorphologySegment } from '../../../../supabase/functions/quran-reader/morphology-data.ts'

// Keep recitation marks that may encode sound. Ignore only explicit layout and pause marks.
export function normalizeArabic(text: string) {
  return (
    text
      .replace(/[\u06d6-\u06dc\u06de\u06e9]/gu, '')
      // In the Mushaf tatweel also serves as a seat for a written hamzah.
      .replace(/ـ(?!\p{M}*[ٕٔ])/gu, '')
      .replaceAll('\u06e1', '\u0652')
      .trim()
      .normalize('NFC')
  )
}

const nounCase: Readonly<Record<string, string>> = {
  NOM: '[ٌُ]',
  ACC: '[ًَ]',
  GEN: '[ٍِ]',
}

export function morphologyIdentity(
  segments: readonly MorphologySegment[],
  baseline: string,
) {
  const stems = segments.filter((segment) => segment.kind === 'stem')
  const stem = stems[0]
  const signature = stems
    .map(({ rawFeatures }) =>
      rawFeatures
        .split('|')
        .filter((token) => /^(POS|LEM):/.test(token))
        .join('|'),
    )
    .join('+')
  if (
    stems.length !== 1 ||
    !stem ||
    !/\bPOS:(N|PN|ADJ)\b/.test(stem.rawFeatures)
  ) {
    return { key: baseline, rules: [], signature }
  }

  const rules: string[] = []
  const forms = segments.map((segment) => normalizeArabic(segment.arabic))
  const stemIndex = segments.indexOf(stem)
  let word = forms[stemIndex] ?? ''
  const articleIndex = stemIndex - 1
  const article = segments[articleIndex]
  if (
    article?.rawFeatures === 'PREFIX|Al+' &&
    /^(?:\{)?lo?$/.test(article.form) &&
    /^[ء-غف-يٱ]/u.test(word)
  ) {
    const sunLetter = /^[تثدذرزسشصضطظلن]/u.test(word)
    if (
      !sunLetter ||
      (article.form.endsWith('l') && /^[تثدذرزسشصضطظلن][َُِ]?ّ/u.test(word))
    ) {
      if (sunLetter) word = word.replace(/^(.[َُِ]?)ّ/u, '$1')
      forms[articleIndex] = ''
      rules.push(sunLetter ? 'assimilated_article' : 'definite_article')
    }
  }

  const features = stem.rawFeatures.split('|')
  const endings = features.filter((token) => Object.hasOwn(nounCase, token))
  const grammaticalCase = endings.length === 1 ? endings[0] : undefined
  const ending = grammaticalCase && nounCase[grammaticalCase]
  // The case of these forms is carried by the number ending as a whole.
  const numberEnding =
    features.some((token) => /^[MF]?D$/.test(token)) ||
    (features.includes('MP') && /(?:uwna|iyna)$/.test(stem.form))
  if (ending && !numberEnding) {
    const tanwinCarrier =
      grammaticalCase === 'ACC' &&
      features.includes('INDEF') &&
      stem.form.endsWith('FA') &&
      stem.lemma &&
      !stem.lemma.endsWith('ا')
    const withoutCase = tanwinCarrier
      ? word.replace(/ً(ّ?)ا$/u, '$1')
      : word.replace(new RegExp(`${ending}(?=ّ?$)`, 'u'), '')
    if (withoutCase !== word) {
      word = withoutCase
      rules.push('noun_case')
    }
  }

  forms[stemIndex] = word
  return { key: forms.join('').normalize('NFC'), rules, signature }
}
