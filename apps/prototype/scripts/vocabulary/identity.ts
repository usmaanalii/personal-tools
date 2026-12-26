import type { MorphologySegment } from 'edge-functions/quran-reader/morphology-data'

import { normalizeArabic } from '../../src/features/quran/normalize-arabic.ts'

export { normalizeArabic }

const nounCase: Readonly<Record<string, string>> = {
  NOM: '[ٌُ]',
  ACC: '[ًَ]',
  GEN: '[ٍِ]',
}

function getArticleRule(article: MorphologySegment | undefined, word: string) {
  if (
    article?.rawFeatures !== 'PREFIX|Al+' ||
    !/^(?:\{)?lo?$/.test(article.form) ||
    !/^[ء-غف-يٱ]/u.test(word)
  )
    return undefined

  if (!/^[تثدذرزسشصضطظلن]/u.test(word)) return 'definite_article'
  if (article.form.endsWith('l') && /^[تثدذرزسشصضطظلن][َُِ]?ّ/u.test(word))
    return 'assimilated_article'

  return undefined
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

  const forms = segments.map((segment) => normalizeArabic(segment.arabic))
  const stemIndex = segments.indexOf(stem)
  const original = forms[stemIndex] ?? ''
  const articleIndex = stemIndex - 1
  const article = getArticleRule(segments[articleIndex], original)
  const word =
    article === 'assimilated_article'
      ? original.replace(/^(.[َُِ]?)ّ/u, '$1')
      : original
  const withoutCase = removeNounCase(word, stem)
  const rules = [
    ...(article ? [article] : []),
    ...(withoutCase !== word ? ['noun_case'] : []),
  ]
  const key = forms
    .map((form, index) => {
      if (article && index === articleIndex) return ''
      if (index === stemIndex) return withoutCase

      return form
    })
    .join('')
    .normalize('NFC')

  return { key, rules, signature }
}

function removeNounCase(word: string, stem: MorphologySegment) {
  const features = stem.rawFeatures.split('|')
  const endings = features.filter((token) => Object.hasOwn(nounCase, token))
  const grammaticalCase = endings.length === 1 ? endings[0] : undefined
  const ending = grammaticalCase && nounCase[grammaticalCase]
  // The case of these forms is carried by the number ending as a whole.
  const numberEnding =
    features.some((token) => /^[MF]?D$/.test(token)) ||
    (features.includes('MP') && /(?:uwna|iyna)$/.test(stem.form))
  if (!ending || numberEnding) return word

  const tanwinCarrier =
    grammaticalCase === 'ACC' &&
    features.includes('INDEF') &&
    stem.form.endsWith('FA') &&
    stem.lemma &&
    !stem.lemma.endsWith('ا')

  return tanwinCarrier
    ? word.replace(/ً(ّ?)ا$/u, '$1')
    : word.replace(new RegExp(`${ending}(?=ّ?$)`, 'u'), '')
}
