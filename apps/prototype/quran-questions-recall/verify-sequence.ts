import { createEditionSource } from '../src/features/mushaf/edition-source'
import type { MushafPageAssets } from '../src/features/mushaf/mushaf-source'
import type { Sequence } from '../src/features/study/qaf-comparison'
import {
  getAayahReference,
  getRangePages,
  getReferencedWords,
} from '../src/features/study/study-mushaf-location'
import { parseStudyPassage } from '../src/features/study/study-passages'
import { normalizePassageText } from '../src/features/study/study-search-text'
import {
  describeSpan,
  normalizeExcerpt,
} from '../src/features/study/verify-comparison'

export const openingWordLimit = 3

function unresolved(): never {
  throw new Error('Could not check the sequence. Preview again to retry.')
}

async function loadSequence(
  { steps }: Sequence['data'],
  source: ReturnType<typeof createEditionSource>,
  signal: AbortSignal,
  currentPage: MushafPageAssets | undefined,
) {
  const { passageIndex } = await import('./study-passage-index').catch(
    unresolved,
  )
  const first = passageIndex.findIndex(
    ({ reference }) => reference === steps[0]?.from,
  )

  steps.forEach(({ from, to }, index) => {
    if (index > 0 && steps[index - 1]?.to !== from)
      throw new Error(
        `data.steps.${index}.from · Start at the previous destination.`,
      )

    if (first < 0 || passageIndex[first + index + 1]?.reference !== to)
      throw new Error(
        `data.steps.${index}.to · Choose the immediately following aayah.`,
      )
  })

  const start = parseStudyPassage(steps[0]?.from ?? '')
  const end = parseStudyPassage(steps.at(-1)?.to ?? '')

  if (!start || !end) unresolved()

  const pages = await getRangePages(
    source,
    [start.surah, start.start],
    [end.surah, end.start],
    signal,
  ).catch(unresolved)
  const printed = await Promise.all(
    pages.map(async (page) => {
      const words =
        page === currentPage?.number
          ? getReferencedWords(currentPage)
          : await source.loadWords(page, { signal })

      return words.flatMap(({ ref, text }) =>
        ref ? [{ ref, text, page }] : [],
      )
    }),
  ).catch(unresolved)
  const groups = Object.groupBy(printed.flat(), (word) =>
    getAayahReference(word.ref),
  )
  const expected = new Map(
    passageIndex
      .slice(first, first + steps.length + 1)
      .map(({ reference, normalized }) => [reference, normalized]),
  )

  return (ref: string) => {
    const words = groups[ref]

    if (
      !words?.length ||
      words.some((word, i) => word.ref !== `${ref}:${i + 1}`)
    )
      unresolved()

    if (
      normalizePassageText(words.map((word) => word.text).join(' ')) !==
      expected.get(ref)
    )
      unresolved()

    return words
  }
}

export async function verifySequence(
  { data }: Sequence,
  edition: Parameters<typeof createEditionSource>[0],
  signal: AbortSignal,
  currentPage?: MushafPageAssets,
) {
  const getWords = await loadSequence(
    data,
    createEditionSource(edition),
    signal,
    currentPage,
  )

  function getPassage({ start, page }: ReturnType<typeof describeSpan>) {
    const [surah = 0, aayah = 0, occurrence] = start.split(':').map(Number)

    return {
      surah,
      start: aayah,
      end: aayah,
      location: { edition, page, occurrence },
    }
  }

  const steps = data.steps.map(({ from, to, ending, opening }, index) => {
    const cue = describeSpan(
      getWords(from).slice(-ending.trim().split(/\s+/u).length),
    )

    if (
      normalizeExcerpt(cue.text) !==
      normalizeExcerpt(ending).replace(/\s+/gu, ' ')
    )
      throw new Error(
        `data.steps.${index}.ending · Use the final words of ${from}.`,
      )

    const words = getWords(to).slice(0, openingWordLimit)
    const answer = describeSpan(words)

    if (
      normalizeExcerpt(answer.text) !==
      normalizeExcerpt(opening).replace(/\s+/gu, ' ')
    )
      throw new Error(
        `data.steps.${index}.opening · Use the first ${words.length} words of ${to}.`,
      )

    return {
      from,
      to,
      ending: { ...cue, passage: getPassage(cue) },
      opening: { ...answer, passage: getPassage(answer) },
      refs: words.map((word) => word.ref),
    }
  })
  const passages = steps.flatMap(({ ending, opening }) => [
    ending.passage,
    opening.passage,
  ])

  return { steps, passages }
}
