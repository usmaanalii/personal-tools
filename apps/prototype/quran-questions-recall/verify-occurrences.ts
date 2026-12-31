import { createEditionSource } from '../src/features/mushaf/edition-source'
import { ZodError } from 'zod'
import { aayahCounts } from '../src/features/mushaf/aayah-counts'
import type { Occurrences } from '../src/features/study/qaf-comparison'
import {
  getAayahReference,
  getRangePages,
} from '../src/features/study/study-mushaf-location'
import { parseStudyPassage } from '../src/features/study/study-passages'
import {
  describeSpan,
  getExcerptSpans,
  normalizeExcerpt,
} from '../src/features/study/verify-comparison'
import { readableArabic } from '../src/features/mushaf/mushaf-source'

function endpoint(ref: string, field: string) {
  const passage = parseStudyPassage(ref)
  if (!passage || passage.end > (aayahCounts[passage.surah - 1] ?? 0))
    throw new Error(`data.${field} · Enter a valid aayah such as 17:68.`)
  return passage
}

export function occurrenceMatcher(data: Occurrences['data']) {
  const phrases = (data.queries ?? [data.query ?? '']).map((phrase, index) => {
    const field = data.queries ? `data.queries.${index}` : 'data.query'
    if (phrase.includes('/'))
      throw new Error(
        `${field} · Use data.queries for alternatives instead of a slash.`,
      )
    const terms = normalizeExcerpt(phrase).split(/\s+/u)
    if (
      !terms.every(
        (term) =>
          term && [...term].every((letter) => readableArabic.test(letter)),
      )
    )
      throw new Error(`${field} · Enter Arabic words.`)
    return terms.join(' ')
  })
  const alternatives = [...new Set(phrases)]

  return (words: Parameters<typeof getExcerptSpans>[0]) => {
    const owners = new Map<string, string>()
    return alternatives.flatMap((phrase) => {
      const spans = getExcerptSpans(words, phrase)
      for (const span of spans) {
        for (const { ref } of span) {
          const owner = owners.get(ref)
          if (owner && owner !== phrase)
            throw new Error(
              `data.queries · Phrases overlap at ${ref}. Use distinct alternatives.`,
            )
          owners.set(ref, phrase)
        }
      }
      return spans
    })
  }
}

export async function verifyOccurrences(
  { data }: Occurrences,
  edition: Parameters<typeof createEditionSource>[0],
  signal: AbortSignal,
) {
  const findSpans = occurrenceMatcher(data)

  if (data.coverage === 'examples' && !data.matches.length)
    throw new Error('data.matches · Provide at least one example.')

  const source = createEditionSource(edition)
  const from = endpoint(data.from, 'from')
  const to = endpoint(data.to, 'to')

  if (
    from.surah > to.surah ||
    (from.surah === to.surah && from.start > to.start)
  )
    throw new Error('data.to · End the interval at or after its start.')

  const references = aayahCounts
    .slice(from.surah - 1, to.surah)
    .flatMap((verses, index) => {
      const id = from.surah + index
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
  ).catch(() => {
    signal.throwIfAborted()
    throw new Error(
      `Could not locate the passage (${edition}). Preview again to retry.`,
    )
  })
  const tokens = await Promise.all(
    pages.map(async (page) => {
      try {
        const words = await source.loadWords(page, { signal })
        return words.flatMap(({ ref, text }) =>
          ref ? [{ ref, text, page }] : [],
        )
      } catch (error) {
        signal.throwIfAborted()
        const reason =
          error instanceof ZodError ||
          error instanceof SyntaxError ||
          error instanceof RangeError
            ? 'Invalid data for'
            : 'Could not load'
        throw new Error(
          `${reason} page ${page} (${edition}). Preview again to retry.`,
        )
      }
    }),
  )
  signal.throwIfAborted()
  const printed = tokens.flat()
  const groups = Object.groupBy(printed, (word) => getAayahReference(word.ref))

  const required =
    data.coverage === 'complete'
      ? references
      : data.matches
          .map((match) => match.ref)
          .filter((ref) => interval.has(ref))

  const incomplete = required.find(
    (ref) =>
      !groups[ref]?.length ||
      groups[ref]?.some((word, i) => word.ref !== `${ref}:${i + 1}`),
  )
  if (incomplete)
    throw new Error(
      `Incomplete word references for ${incomplete} (${edition}). Preview again to retry.`,
    )

  const spansByRef = new Map(
    [...new Set(required)].map((ref) => [ref, findSpans(groups[ref] ?? [])]),
  )

  const evidence = data.matches.map(({ ref, context }, index) => {
    const field = `data.matches.${index}`

    if (!interval.has(ref))
      throw new Error(`${field}.ref · Outside the search interval.`)

    const words = groups[ref] ?? []
    const [excerpt, another] = getExcerptSpans(words, context)
    const [span, repeat] = (spansByRef.get(ref) ?? []).filter((span) =>
      span.every((word) => excerpt?.includes(word)),
    )

    if (repeat && data.queries)
      throw new Error(`${field}.context · Include only one matching phrase.`)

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
      .flatMap((ref) => spansByRef.get(ref) ?? [])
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
