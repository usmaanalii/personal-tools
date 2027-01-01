import { createEditionSource } from '../src/features/mushaf/edition-source'
import type {
  MushafSource,
  WordReference,
} from '../src/features/mushaf/mushaf-source'
import { getPassagePages } from '../src/features/study/study-mushaf-location'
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
    readonly page: number
  }[]
}

type ComparisonWord<T> = { readonly ref: T; readonly text: string }

export type ComparisonText = {
  readonly label: string
  readonly aayahs: readonly ComparisonAayah[]
}

function* getAlignmentRows(
  first: readonly ComparisonWord<unknown>[],
  second: readonly ComparisonWord<unknown>[],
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

export function getMatchingWords<T>(
  first: readonly ComparisonWord<T>[],
  second: readonly ComparisonWord<T>[],
) {
  const lengths = [...getAlignmentRows(first, second)]

  function traceback(i: number, j: number): readonly (readonly [T, T])[] {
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

export type ComparisonSource = ReturnType<typeof createEditionSource>

export async function loadComparisonText(
  first: StudyPassage,
  second: StudyPassage,
  signal: AbortSignal,
  edition: MushafSource['edition'] | ComparisonSource,
) {
  const source =
    typeof edition === 'string' ? createEditionSource(edition) : edition
  const ranges = await Promise.all(
    [first, second].map((passage) => getPassagePages(source, passage, signal)),
  )
  const pages = [...new Set(ranges.flat())].sort((a, b) => a - b)
  const content = await Promise.all(
    pages.map(async (page) => {
      const tokens = await source.loadWords(page, { signal })

      return tokens.flatMap(({ ref, text }) =>
        ref ? [{ ref, text, page, reference: getAayahReference(ref) }] : [],
      )
    }),
  )
  const words = content.flat()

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
