import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { getQulPassagePage } from '../src/features/mushaf/qul-passage-page'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import {
  formatPassage,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'

type ComparisonAayah = {
  readonly reference: string
  readonly words: readonly {
    readonly ref: WordReference
    readonly text: string
  }[]
}

type ComparisonWord = ComparisonAayah['words'][number]
type WordMatch = readonly [WordReference, WordReference]

export type ComparisonText = {
  readonly label: string
  readonly aayahs: readonly ComparisonAayah[]
}

function* getAlignmentRows(
  first: readonly ComparisonWord[],
  second: readonly ComparisonWord[],
) {
  let previous = Array.from({ length: second.length + 1 }, () => 0)
  yield previous

  for (const left of first) {
    let prefixLength = 0
    const row = second.map((right, index) => {
      prefixLength =
        left.text === right.text
          ? (previous[index] ?? 0) + 1
          : Math.max(previous[index + 1] ?? 0, prefixLength)

      return prefixLength
    })

    previous = [0, ...row]
    yield previous
  }
}

function getMatchingWords(
  first: readonly ComparisonWord[],
  second: readonly ComparisonWord[],
) {
  const lengths = [...getAlignmentRows(first, second)]

  function traceback(i: number, j: number): readonly WordMatch[] {
    const left = first[i - 1]
    const right = second[j - 1]
    if (!left || !right) return []

    if (left.text === right.text) {
      return [[left.ref, right.ref], ...traceback(i - 1, j - 1)]
    }

    return (lengths[i - 1]?.[j] ?? 0) >= (lengths[i]?.[j - 1] ?? 0)
      ? traceback(i - 1, j)
      : traceback(i, j - 1)
  }

  return traceback(first.length, second.length)
}

export function getComparisonMatches([first, second]: readonly [
  ComparisonText,
  ComparisonText,
]) {
  const matches = first.aayahs.flatMap((aayah, index) =>
    getMatchingWords(aayah.words, second.aayahs[index]?.words ?? []),
  )

  return [
    new Set(matches.map(([left]) => left)),
    new Set(matches.map(([, right]) => right)),
  ] as const
}

function getPassagePages({ surah, start, end }: StudyPassage) {
  const first = getQulPassagePage(`${surah}:${start}:1`)
  const last = getQulPassagePage(`${surah}:${end}:999`)

  return Array.from({ length: last - first + 1 }, (_, index) => first + index)
}

export async function loadComparisonText(
  first: StudyPassage,
  second: StudyPassage,
  signal: AbortSignal,
) {
  const source = createQulSource()
  const pages = [
    ...new Set([...getPassagePages(first), ...getPassagePages(second)]),
  ].sort((a, b) => a - b)
  const content = await Promise.all(
    pages.map((page) => source.loadWords(page, { signal })),
  )
  const words = content
    .flat()
    .flatMap(({ ref, text }) =>
      ref ? [{ ref, text, reference: getAayahReference(ref) }] : [],
    )

  function getPassageText(passage: StudyPassage): ComparisonText {
    const aayahs = Array.from(
      { length: passage.end - passage.start + 1 },
      (_, index) => {
        const reference = `${passage.surah}:${passage.start + index}`
        const aayahWords = words.filter((word) => word.reference === reference)
        if (
          aayahWords.length === 0 ||
          aayahWords.some(
            ({ ref }, position) => ref !== `${reference}:${position + 1}`,
          )
        )
          throw new Error('Passage text unavailable')

        return { reference, words: aayahWords }
      },
    )

    return { label: formatPassage(passage), aayahs }
  }

  return [getPassageText(first), getPassageText(second)] as const
}
