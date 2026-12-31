import type {
  MushafPageAssets,
  MushafSource,
  WordReference,
} from '../mushaf/mushaf-source'
import type { createEditionSource } from '../mushaf/edition-source'
import { getQulPassagePage } from '../mushaf/qul-passage-page'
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

export type PassageSource = Pick<
  ReturnType<typeof createEditionSource>,
  'edition' | 'pageCount' | 'loadWords'
>

export function getPassagePages(
  source: PassageSource,
  { surah, start, end }: StudyPassage,
  signal: AbortSignal,
) {
  return getRangePages(source, [surah, start], [surah, end], signal)
}

export async function getRangePages(
  source: PassageSource,
  [firstSurah, start]: readonly [number, number],
  [lastSurah, end]: readonly [number, number],
  signal: AbortSignal,
) {
  const { edition } = source
  const index = edition === 'foundation-1441h' ? 'qul-1421h' : edition
  const firstWord: WordReference = `${firstSurah}:${start}:1`
  const first = getQulPassagePage(firstWord, index)
  const last = getQulPassagePage(`${lastSurah}:${end}:999`, index)

  if (edition !== 'foundation-1441h')
    return Array.from(
      { length: last - first + 1 },
      (_, offset) => first + offset,
    )

  const [from, to] = await Promise.all([
    locateAayahPage(source, first, `${firstSurah}:${start}`, signal, firstWord),
    locateAayahPage(source, last, `${lastSurah}:${end}`, signal),
  ])

  return Array.from({ length: to - from + 1 }, (_, offset) => from + offset)
}

export async function locateAayahPage(
  source: PassageSource,
  hint: number,
  aayah: string,
  signal: AbortSignal,
  occurrence?: WordReference,
) {
  let first = 1
  let last = source.pageCount
  const check = async (number: number) => {
    const tokens = await source.loadWords(number, { signal })
    signal.throwIfAborted()
    const words = tokens.flatMap(({ ref }) => (ref ? [{ ref }] : []))
    const low = words[0]
    const high = words.at(-1)
    if (!low || !high) throw new Error('Missing passage references')

    if (compareAayahs(high.ref, aayah) < 0) {
      first = number + 1
      return undefined
    }

    if (compareAayahs(low.ref, aayah) > 0) {
      last = number - 1
      return undefined
    }

    if (!words.some(({ ref }) => getAayahReference(ref) === aayah))
      throw new Error('Passage absent from the destination page')

    if (!occurrence || words.some(({ ref }) => ref === occurrence))
      return number

    const position = Number(occurrence.split(':')[2])
    const previous =
      getAayahReference(low.ref) === aayah &&
      position < Number(low.ref.split(':')[2])
    const next =
      getAayahReference(high.ref) === aayah &&
      position > Number(high.ref.split(':')[2])

    if (!previous && !next) return number

    const adjacent = previous ? number - 1 : number + 1

    if (adjacent < 1 || adjacent > source.pageCount) return number

    const continuation = await source.loadWords(adjacent, { signal })
    signal.throwIfAborted()

    return continuation.some(({ ref }) => ref === occurrence)
      ? adjacent
      : number
  }

  const origin = Math.min(hint, last)
  const nearby = await check(origin)
  if (nearby) return nearby

  const neighbour = first > origin ? first : last
  const adjacent =
    neighbour >= first && neighbour <= last ? await check(neighbour) : undefined

  if (adjacent) return adjacent

  while (first <= last) {
    const match = await check(first + Math.floor((last - first) / 2))
    if (match) return match
  }

  throw new Error('Passage unavailable in this edition')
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
