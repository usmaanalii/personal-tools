import type { LaneEntry } from '@scratch-pages/api-contracts/quran-lane'
import type { WordGrammar } from '@scratch-pages/api-contracts/quran-reading'

type Segment = Extract<WordGrammar, { status: 'available' }>['segments'][number]

function getVocalisation(text: string) {
  return text
    .normalize()
    .replace(/^ءَا/u, 'آ')
    .replace(/(.)آ/gu, '$1ا')
    .replaceAll('ٓ', '')
    .replaceAll('ۢ', '')
    .replace(/([ًٌٍَُِ])ّ/gu, 'ّ$1')
    .replace(/^(.)ّ/u, '$1')
    .replace(/^ٱ/, 'اِ')
    .replaceAll('ىٰ', 'ى')
    .replace(/َ?ٰ/gu, 'َا')
    .replace(/[ًٌٍ]$/u, '')
    .replaceAll('ْ', '')
    .replaceAll('ى', 'ي')
}

const forms = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
]

function getRootKey(root: string) {
  return root
    .replaceAll('ى', 'ي')
    .replace(/[أإؤئء]/gu, 'ا')
    .replace(/^(.)(.)\2$/u, '$1$2')
}

function getVerbLetters(word: string) {
  return word.replace(/^[أإ]/u, 'ا').match(/[^َُِ][َُِ]?/gu) ?? []
}

function isPartialVerb(target: string, printed: string) {
  const expected = getVerbLetters(target)
  const actual = getVerbLetters(printed)

  return (
    actual.length === expected.length &&
    actual.every((letter, index) => expected[index]?.startsWith(letter))
  )
}

export function getLaneEvidence(entry: LaneEntry, stem: Segment) {
  if (!stem.lemma) return undefined

  const name = stem.partOfSpeech === 'Proper noun'
  const nominal = [
    'Noun',
    'Adjective',
    'Location adverb',
    'Time adverb',
  ].includes(stem.partOfSpeech)

  if (!name && !nominal && /[ًٌٍ]ّ?$/u.test(entry.headword.normalize()))
    return undefined
  if (name && (!stem.root || stem.root !== entry.root)) return undefined
  if (stem.root && getRootKey(stem.root) !== getRootKey(entry.root))
    return undefined

  const printed = entry.blocks
    .find((block) => block.kind === 'form')
    ?.runs.find((run) => /^\d+$/u.test(run.text.trim()))?.text
  const verb = stem.partOfSpeech === 'Verb'
  const form =
    stem.features.find((feature) => feature.startsWith('Verb form ')) ??
    'Verb form I'

  if (verb !== Boolean(printed)) return undefined
  if (printed && form !== `Verb form ${forms[Number(printed) - 1]}`)
    return undefined

  const target = getVocalisation(
    name ? stem.lemma.replace(/^ٱل/u, 'ال') : stem.lemma,
  )
  const heading = getVocalisation(
    name ? entry.headword.replace('لّٰ', 'لَّ') : entry.headword,
  )

  if (target === heading) return 'reading'

  if (verb) return getVerbEvidence(target, heading, entry, stem)

  const short = heading.replace(/[َُِ]$/u, '')

  if (target === short) return 'reading'
  if (!['Noun', 'Adjective'].includes(stem.partOfSpeech)) return undefined

  return target === short.replace(/^ال(.)ّ?/u, '$1') ? 'reading' : undefined
}

function getVerbEvidence(
  target: string,
  heading: string,
  entry: LaneEntry,
  stem: Segment,
) {
  const first = heading.split(' ', 1)[0] ?? ''
  const citation = first.replace(/هُ$/u, '')
  const alternatives = [
    target,
    target.replace(/َي$/u, 'َا'),
    target.replace(/َي$/u, 'ي'),
  ]

  if (first === target || alternatives.includes(citation)) return 'reading'
  if (!stem.root || entry.root !== stem.root) return undefined

  const printedFirst = entry.headword.startsWith('ٱ')
    ? first.replace(/^اِ/u, 'ا')
    : first
  const partial = printedFirst.replace(/هُ?$/u, '')
  const inflected = partial.replace(/تُ?$/u, '')

  return [first, partial, inflected].some((word) => isPartialVerb(target, word))
    ? 'form'
    : undefined
}
