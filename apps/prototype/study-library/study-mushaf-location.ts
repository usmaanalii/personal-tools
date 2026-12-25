import type {
  MushafPageAssets,
  MushafSource,
  WordReference,
} from '../src/features/mushaf/mushaf-source'
import { normalizeArabic } from '../src/features/quran/normalize-arabic'
import { formatPassage, type StudyPassage } from './study-passages'
import type { StudyQuestion } from './study-question-client'

export function getReferencedWords(page: MushafPageAssets) {
  return page.lines.flatMap((line) =>
    line.type === 'ayah'
      ? line.tokens.flatMap(({ ref, text }) => (ref ? [{ ref, text }] : []))
      : [],
  )
}

function compareAayahs(a: string, b: string) {
  const [surahA = 0, aayahA = 0] = a.split(':').map(Number)
  const [surahB = 0, aayahB = 0] = b.split(':').map(Number)

  return surahA - surahB || aayahA - aayahB
}

export function getAayahReference(ref: WordReference) {
  return ref.split(':').slice(0, 2).join(':')
}

export function getStudyPassageWord(
  passage: StudyPassage,
): WordReference | null {
  const occurrence = passage.location?.occurrence
  return occurrence ? `${passage.surah}:${passage.start}:${occurrence}` : null
}

export function getVisibleStudyLocation(
  question: StudyQuestion,
  words: readonly { ref: WordReference }[],
  edition: MushafSource['edition'],
) {
  const word = question.word
  if (
    word &&
    question.edition === edition &&
    words.some(({ ref }) => ref === word)
  ) {
    return {
      label: `${getAayahReference(word)} · Word ${word.split(':')[2]}`,
      word,
      aayah: getAayahReference(word),
    }
  }

  for (const passage of question.passages ?? []) {
    const capturedWord = getStudyPassageWord(passage)
    if (
      capturedWord &&
      passage.location?.edition === edition &&
      words.some(({ ref }) => ref === capturedWord)
    ) {
      return {
        label: `${getAayahReference(capturedWord)} · Word ${passage.location.occurrence}`,
        word: capturedWord,
        aayah: getAayahReference(capturedWord),
      }
    }
  }

  const aayahs = words.map(({ ref }) => getAayahReference(ref))
  const primary = `${question.surah}:${question.aayah}`
  if (
    (!word || (question.edition && question.edition !== edition)) &&
    aayahs.includes(primary)
  )
    return { label: primary, aayah: primary, word: null }

  for (const passage of question.passages ?? []) {
    if (passage.location?.edition === edition && passage.location.occurrence)
      continue
    const match = aayahs.find((aayah) => {
      const [surah, number = 0] = aayah.split(':').map(Number)

      return (
        surah === passage.surah &&
        passage.start <= number &&
        number <= passage.end
      )
    })
    if (match)
      return { label: formatPassage(passage), aayah: match, word: null }
  }

  return undefined
}

export async function locateStudyAayah(
  source: MushafSource,
  hint: number,
  aayah: string,
  signal: AbortSignal,
  occurrence?: WordReference,
) {
  let first = 1
  let last = source.pageCount
  const check = async (number: number) => {
    const page = await source.load(number, signal, false)
    signal.throwIfAborted()
    const words = getReferencedWords(page)
    const low = words[0]
    const high = words.at(-1)
    if (!low || !high) throw new Error('Missing passage references')
    if (words.some(({ ref }) => getAayahReference(ref) === aayah)) {
      if (!occurrence || words.some(({ ref }) => ref === occurrence))
        return page

      const position = Number(occurrence.split(':')[2])
      const previous =
        getAayahReference(low.ref) === aayah &&
        position < Number(low.ref.split(':')[2])
      const next =
        getAayahReference(high.ref) === aayah &&
        position > Number(high.ref.split(':')[2])
      const adjacent = previous ? number - 1 : next ? number + 1 : number
      if (adjacent === number || adjacent < 1 || adjacent > source.pageCount)
        return page

      const continuation = await source.load(adjacent, signal, false)
      signal.throwIfAborted()

      return getReferencedWords(continuation).some(
        ({ ref }) => ref === occurrence,
      )
        ? continuation
        : page
    }

    if (compareAayahs(high.ref, aayah) < 0) first = number + 1
    else if (compareAayahs(low.ref, aayah) > 0) last = number - 1
    else throw new Error('Passage absent from the destination page')

    return undefined
  }

  const origin = Math.min(hint, last)
  const nearby = await check(origin)
  if (nearby) return nearby

  const neighbour = first > origin ? first : last
  if (neighbour >= first && neighbour <= last) {
    const adjacent = await check(neighbour)
    if (adjacent) return adjacent
  }

  while (first <= last) {
    const match = await check(first + Math.floor((last - first) / 2))
    if (match) return match
  }

  throw new Error('Passage unavailable in this edition')
}

export function getEditionWord(
  page: MushafPageAssets,
  original: { readonly ref: WordReference; readonly text: string } | undefined,
) {
  if (!original) return undefined

  return getReferencedWords(page).find(
    ({ ref, text }) =>
      ref === original.ref &&
      normalizeArabic(text) === normalizeArabic(original.text),
  )?.ref
}

export function withVerifiedPage(
  source: MushafSource,
  verified: MushafPageAssets,
): MushafSource {
  return {
    ...source,
    load: (number, signal, reload) =>
      number === verified.number && !reload
        ? Promise.resolve(verified)
        : source.load(number, signal, reload),
  }
}
