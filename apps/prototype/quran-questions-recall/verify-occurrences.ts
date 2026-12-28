import { createEditionSource } from '../src/features/mushaf/edition-source'
import { getChapters } from '../src/features/quran/quran-api'
import type { Occurrences } from '../src/features/study/qaf-comparison'
import {
  getAayahReference,
  getRangePages,
} from '../src/features/study/study-mushaf-location'
import { confirmPassages } from '../src/features/study/study-passages'
import {
  describeSpan,
  getExcerptSpans,
  normalizeExcerpt,
} from './verify-comparison'
import { readableArabic } from '../src/features/mushaf/mushaf-source'

function lookupFailed(): never {
  throw new Error('Could not check the full passage. Preview again to retry.')
}

export async function verifyOccurrences(
  { data }: Occurrences,
  edition: Parameters<typeof createEditionSource>[0],
  signal: AbortSignal,
) {
  if (
    !normalizeExcerpt(data.query)
      .split(/\s+/u)
      .every(
        (term) =>
          term && [...term].every((letter) => readableArabic.test(letter)),
      )
  )
    throw new Error('data.query · Enter Arabic words.')

  if (data.coverage === 'examples' && !data.matches.length)
    throw new Error('data.matches · Provide at least one example.')

  const source = createEditionSource(edition)
  const catalogue = getChapters(signal).catch(lookupFailed)
  const [from, to = from] = await confirmPassages(
    [data.from, data.to].join(','),
    signal,
    catalogue,
  )

  if (!from || !to) throw new Error('Check the search interval.')

  if (
    from.surah > to.surah ||
    (from.surah === to.surah && from.start > to.start)
  )
    throw new Error('data.to · End the interval at or after its start.')

  const chapters = (await catalogue).filter(
    ({ id }) => id >= from.surah && id <= to.surah,
  )

  if (chapters.length !== to.surah - from.surah + 1) lookupFailed()

  const references = chapters.flatMap(({ id, verses }) => {
    const first = id === from.surah ? from.start : 1
    const last = id === to.surah ? to.start : verses

    return Array.from(
      { length: last - first + 1 },
      (_, i) => `${id}:${first + i}`,
    )
  })
  const interval = new Set(references)

  const pages = await getRangePages(
    source,
    [from.surah, from.start],
    [to.surah, to.start],
    signal,
  ).catch(lookupFailed)
  const tokens = await Promise.all(
    pages.map(async (page) =>
      (await source.loadWords(page, { signal })).flatMap(({ ref, text }) =>
        ref ? [{ ref, text, page }] : [],
      ),
    ),
  ).catch(lookupFailed)
  const printed = tokens.flat()
  const groups = Object.groupBy(printed, (word) => getAayahReference(word.ref))

  const required =
    data.coverage === 'complete'
      ? references
      : data.matches
          .map((match) => match.ref)
          .filter((ref) => interval.has(ref))

  if (
    required.some(
      (ref) =>
        !groups[ref]?.length ||
        groups[ref]?.some((word, i) => word.ref !== `${ref}:${i + 1}`),
    )
  )
    lookupFailed()

  const evidence = data.matches.map(({ ref, context }, index) => {
    const field = `data.matches.${index}`

    if (!interval.has(ref))
      throw new Error(`${field}.ref · Outside the search interval.`)

    const words = groups[ref] ?? []
    const [excerpt, another] = getExcerptSpans(words, context)
    const [span, repeat] = getExcerptSpans(excerpt ?? [], data.query)

    if (another || repeat)
      throw new Error(
        `${field}.context · Use a wider context to identify one match.`,
      )

    if (!span || !excerpt)
      throw new Error(
        `${field}.context · Include the query in consecutive words from this aayah.`,
      )

    const match = describeSpan(span)
    const offset = excerpt.findIndex((word) => word.ref === match.start)

    return {
      ...match,
      before: excerpt
        .slice(0, offset)
        .map((word) => word.text)
        .join(' '),
      after: excerpt
        .slice(offset + span.length)
        .map((word) => word.text)
        .join(' '),
    }
  })
  const byStart = new Map(evidence.map((hit) => [hit.start, hit]))
  const hits = printed.flatMap(({ ref }) => byStart.get(ref) ?? [])
  const missing =
    data.coverage === 'complete' &&
    references
      .flatMap((ref) => getExcerptSpans(groups[ref] ?? [], data.query))
      .find(([word]) => word && !byStart.has(word.ref))

  if (missing)
    throw new Error(
      `data.matches · Missing match at ${missing[0]?.ref}. Add its context or choose examples.`,
    )

  const passages = hits.map(({ start, page }) => {
    const [surah = 0, aayah = 0, occurrence] = start.split(':').map(Number)

    return {
      surah,
      start: aayah,
      end: aayah,
      location: { edition, page, occurrence },
    }
  })

  return { hits, passages }
}
