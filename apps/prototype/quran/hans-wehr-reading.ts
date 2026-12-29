import {
  getSpelling,
  type HansWehrEntry,
  type HansWehrLookup,
  type getPrivateEntries,
} from './hans-wehr-data'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'

const sounds = new Map(
  [...'بتثجحخدذرزسشصضطظعغفقكلمنهويَُِ'].map((letter, index) => [
    letter,
    'btṯjḥḫdḏrzsšṣḍṭẓ‘ġfqklmnhwyaui'.charAt(index),
  ]),
)

function getVariant(lemma: string) {
  return lemma.replaceAll('ِى', 'ِي').replaceAll('ىْ', 'يْ')
}

function getAlternateSpelling(lemma: string) {
  return getVariant(lemma).replaceAll('ٰ', '').replace(/ْي$/u, 'ْى')
}

function getAlternateRoot(root: string, lemma: string) {
  if (/ء[َُِ]?$/u.test(lemma)) return root.replace(/ا$/u, 'ء')
  if (/ى[ٰٓ]*$/u.test(lemma)) return root.replace(/ي$/u, 'ى')

  return root
}

export async function readSpellingVariants(
  read: (
    lookup: HansWehrLookup,
    signal: AbortSignal,
  ) => ReturnType<typeof getPrivateEntries>,
  lookup: HansWehrLookup,
  signal: AbortSignal,
) {
  const entries = await read(lookup, signal)

  if (!entries || !lookup.lemma) return entries

  const lemma = getAlternateSpelling(lookup.lemma)
  const root =
    !entries.length && lookup.root
      ? getAlternateRoot(lookup.root, lookup.lemma)
      : lookup.root

  if (root === lookup.root && getSpelling(lemma) === getSpelling(lookup.lemma))
    return entries

  if (entries.some((entry) => getMatchingReading(entry, lookup.lemma)))
    return entries

  signal.throwIfAborted()

  const alternatives = await read({ root, lemma }, signal)

  if (!alternatives) return null

  if (root !== lookup.root) {
    const original = lookup.lemma

    return alternatives.filter(
      (entry) =>
        getMatchingReading(entry, original) ||
        getVerbMarkers(entry).some(
          ([, number, word]) =>
            word && matchesVerb(original, word, `Verb form ${number}`),
        ),
    )
  }

  const additional = alternatives.filter(
    (entry) =>
      entry.match === 'headword' && getMatchingReading(entry, lookup.lemma),
  )

  return [...entries, ...additional]
}

function getReading(lemma: string) {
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

function getVerbKey(text: string) {
  return text
    .replace(/^ءَا/, 'آ')
    .normalize('NFD')
    .replace(/^ٱ/, 'ا')
    .replace(/^اِ/, 'ا')
    .replace(/[ْٕٓٔ]/gu, '')
    .replace(/ى[َٰ]?$/u, 'ى')
    .replaceAll('ٰ', 'ا')
}

function matchesVerb(lemma: string, word: string, label: string) {
  const target = getVerbKey(lemma)
  const printed = getVerbKey(word)

  if (target === printed) return true

  if (target === printed.replace(/َ[وي]َ$/u, 'َى')) return true

  if (label === 'Verb form VIII')
    return target === printed.replace(/^اتتَ/u, 'اتَّ')

  if (label === 'Verb form IV' || label === 'Verb form X')
    return target === printed.replace(/([ء-ي])[وي]َ/u, '$1َا')

  return false
}

function getVerbMarkers(entry: HansWehrEntry) {
  return [
    ...entry.definition.matchAll(
      /(?:^|\s)([IVX]+)\s+\(([\u0621-\u0652ٰٱ]+)\)/gu,
    ),
  ]
}

function getVerbSections(
  entry: HansWehrEntry,
  stem: Extract<
    QuranWord['grammar'],
    { status: 'available' }
  >['segments'][number],
) {
  const { root, lemma, features } = stem

  if (!root || !lemma) return []

  const roots = [root, getAlternateRoot(root, lemma)]

  if (
    !roots.some(
      (candidate) => getSpelling(candidate) === getSpelling(entry.word),
    )
  )
    return []

  const markers = getVerbMarkers(entry)
  const citations = features.includes('Passive')
    ? [lemma, lemma.replace(/[ُِ]/gu, 'َ')]
    : [lemma]

  return markers.flatMap((marker, index) => {
    const [, number, word] = marker
    const label = `Verb form ${number}`

    if (
      !word ||
      !features.includes(label) ||
      !citations.some((citation) => matchesVerb(citation, word, label))
    )
      return []

    const definition = entry.definition
      .slice(marker.index + marker[0].length, markers[index + 1]?.index)
      .trim()

    return definition ? [{ word, label, definition, offset: marker.index }] : []
  })
}

function getArticleReading(entry: HansWehrEntry, lemma: string) {
  if (entry.match !== 'root' || !entry.word.startsWith('ال')) return

  const word = entry.word.slice(2)
  const spellings = [
    getSpelling(lemma),
    getSpelling(getAlternateSpelling(lemma)),
  ]

  if (!spellings.includes(getSpelling(word))) return

  const target = getReading(lemma)
  const [head, reading] = entry.definition.split(/\s+/u, 2)

  if (head !== entry.word || !target) return

  if (reading === `al-${target}`) return reading
  if (reading === `a${target.charAt(0)}-${target}`) return reading

  return undefined
}

function getMatchingReading(entry: HansWehrEntry, lemma?: string) {
  if (!lemma) return

  const [, head, variant, alternate, readings] =
    /^([^\s,]+)(?:, ([\u0621-\u0652]+)| \(([\u0621-\u0652]+)\))?\s+([\p{Script=Latin}‘’]+(?:, [\p{Script=Latin}‘’]+)*)2?(?=[\s,;:│]|$)/u.exec(
      entry.definition.replace(/^(\S+) \(coll\.\) /u, '$1 '),
    ) ?? []

  if (
    !readings ||
    ![head, variant, alternate].some(
      (word) =>
        word &&
        [getSpelling(lemma), getSpelling(getAlternateSpelling(lemma))].includes(
          getSpelling(word),
        ),
    )
  )
    return

  const target = getReading(getVariant(lemma))
  const variants = [
    ...(entry.definition
      .split('│')[0]
      ?.matchAll(/; -- (\S+) (?=\d+\. |\()/gu) ?? []),
  ]
  const opening = readings
    .split(', ')
    .filter(
      (reading) => !/^(?:and|in|of|on|or|see|the|to|with)$/u.test(reading),
    )
  const candidates = [...opening, ...variants.map((part) => part[1])]

  return candidates.find(
    (reading) =>
      reading &&
      reading.length === target.length &&
      [...target].every((letter, index) =>
        (variantsBySound.get(letter) ?? letter).includes(reading.charAt(index)),
      ),
  )
}

const variantsBySound = new Map([
  ['ḏ', 'ḏd'],
  ['ṯ', 'ṯt'],
  ['ḫ', 'ḫkḳ'],
  ['ġ', 'ġg'],
  ['j', 'jǧ'],
])

export function getHeadwords(
  entries: readonly HansWehrEntry[],
  lemma?: string,
  grammar?: QuranWord['grammar'],
  root?: string,
) {
  const stem =
    grammar?.status === 'available'
      ? grammar.segments.find(
          (segment) =>
            segment.kind === 'stem' &&
            segment.lemma === lemma &&
            (segment.root ?? undefined) === root,
        )
      : undefined
  const compatible = entries.filter(
    (entry) =>
      !stem ||
      stem.partOfSpeech === 'Verb' ||
      !/^\S+ \S+ (?:\(pass\.\) and [IVX]+ |[aiu] (?:\([^()]*\) )?to )/u.test(
        entry.definition,
      ),
  )
  const heads = compatible.filter((entry) => entry.match === 'headword')
  const verbs = entries.filter(
    (entry) =>
      stem?.partOfSpeech === 'Verb' &&
      root &&
      getSpelling(entry.word) === getSpelling(root) &&
      /^\S+ \([\u0621-\u0652]+\) /u.test(entry.definition) &&
      getMatchingReading(entry, lemma),
  )
  const hasArticle =
    grammar?.status === 'available' &&
    grammar.segments.some(
      (segment) =>
        segment.kind === 'prefix' && segment.partOfSpeech === 'Determiner',
    )
  const nominal =
    stem &&
    (['Noun', 'Adjective'].includes(stem.partOfSpeech) ||
      (stem.partOfSpeech === 'Proper noun' && hasArticle))
  const direct = (verbs.length ? verbs : compatible).flatMap((entry) => {
    const reading =
      getMatchingReading(entry, lemma) ??
      (nominal && lemma ? getArticleReading(entry, lemma) : undefined)

    return reading ? [{ id: entry.id, reading }] : []
  })
  const surface = stem?.arabic
  const interrogative = stem?.partOfSpeech === 'Interrogative particle'
  const canUseEnding =
    (!direct.length || interrogative) &&
    lemma &&
    surface &&
    /(?:particle|adverb|Conjunction|Preposition)$/u.test(stem.partOfSpeech) &&
    /[َُِ]$/u.test(surface) &&
    getReading(surface.slice(0, -1)) === getReading(lemma)
  const alternatives = canUseEnding
    ? heads.flatMap((entry) => {
        if (
          direct.length &&
          !/^\S+ \S+ \(interrogative\b/u.test(entry.definition)
        )
          return []

        const reading = getMatchingReading(entry, surface)

        return reading ? [{ id: entry.id, reading }] : []
      })
    : []
  const names = direct.filter(({ id }) =>
    heads.some(
      (entry) =>
        entry.id === id &&
        /^\S+ \S+ [A-Z][a-z]+(?:$| │)/u.test(entry.definition),
    ),
  )
  const clearName =
    stem?.partOfSpeech === 'Proper noun' &&
    names.length === 1 &&
    direct.every(
      ({ id }) =>
        id === names[0]?.id ||
        heads.some(
          (entry) =>
            entry.id === id &&
            /^\S+ \S+ (?:[fm]\.,? )?pl\. /u.test(entry.definition),
        ),
    )
  const preferred = clearName ? names : direct
  const competingPreposition =
    stem?.partOfSpeech === 'Noun' &&
    direct.some(({ reading }) =>
      heads.some(
        ({ definition }) =>
          definition.split(' ', 3).slice(1).join(' ') === `${reading}a (prep.)`,
      ),
    )
  const resolved = alternatives.length === 1 ? alternatives : preferred
  const matches = competingPreposition ? [] : resolved
  const sections =
    stem?.partOfSpeech === 'Verb' && !matches.length
      ? entries.flatMap((entry) =>
          getVerbSections(entry, stem).map((section) => ({
            ...section,
            id: entry.id,
          })),
        )
      : []

  return {
    matches,
    sections,
    primary: matches.length || sections.length ? matches : heads,
  }
}
