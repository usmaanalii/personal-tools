import { aayahCounts } from '../src/features/mushaf/aayah-counts'
import type { Occurrences } from '../src/features/study/qaf-comparison'
import {
  getAayahReference,
  getPassagePages,
  getRangePages,
} from '../src/features/study/study-mushaf-location'
import {
  describeSpan,
  getExcerptSpans,
  normalizeExcerpt,
  parseImportReference,
} from '../src/features/study/verify-comparison'
import { readableArabic } from '../src/features/mushaf/mushaf-source'
import {
  CaptureInputError,
  type ImportAttempt,
} from '../src/features/study/import-attempt'

function matchesContextWord(term: string, source: string) {
  const spelling = term.replace(/^آ/u, 'ءا')

  return (
    spelling === normalizeExcerpt(source) ||
    spelling === normalizeExcerpt(source.replace(/(?<![اوى])\u0670/gu, 'ا'))
  )
}

function getContextSpans(
  words: Parameters<typeof getExcerptSpans>[0],
  context: string,
) {
  const exact = getExcerptSpans(words, context)

  if (exact.length) return exact

  return getExcerptSpans(words, context, matchesContextWord)
}

export function occurrenceMatcher(data: Occurrences['data']) {
  const phrases = (data.queries ?? [data.query ?? '']).map((phrase, index) => {
    const field = data.queries ? `data.queries.${index}` : 'data.query'
    if (phrase.includes('/'))
      throw new CaptureInputError(
        `${field} · Use data.queries for alternatives instead of a slash.`,
      )
    const terms = normalizeExcerpt(phrase).split(/\s+/u)
    if (
      !terms.every(
        (term) =>
          term && [...term].every((letter) => readableArabic.test(letter)),
      )
    )
      throw new CaptureInputError(`${field} · Enter Arabic words.`)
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
            throw new CaptureInputError(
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
  attempt: ImportAttempt,
  signal: AbortSignal,
) {
  const findSpans = occurrenceMatcher(data)

  if (data.coverage === 'examples' && !data.matches.length)
    throw new CaptureInputError('data.matches · Provide at least one example.')

  const { source } = attempt
  const { edition } = source
  const from = parseImportReference(data.from, 'data.from')
  const to = parseImportReference(data.to, 'data.to')

  if (
    from.surah > to.surah ||
    (from.surah === to.surah && from.start > to.start)
  )
    throw new CaptureInputError(
      'data.to · End the interval at or after its start.',
    )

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

  const cited = new Set(data.matches.map(({ ref }) => ref))
  const required =
    data.coverage === 'complete'
      ? references
      : references.filter((ref) => cited.has(ref))

  const range =
    data.coverage === 'complete'
      ? getRangePages(
          source,
          [from.surah, from.start],
          [to.surah, to.start],
          signal,
        )
      : Promise.all(
          required.map((ref) =>
            getPassagePages(
              source,
              parseImportReference(ref, 'matches'),
              signal,
            ),
          ),
        ).then((ranges) => ranges.flat())
  const pages = [...new Set(await attempt.resolveRange(range))]
  const tokens = await Promise.all(
    pages.map(async (page) => {
      const words = await source.loadWords(page, { signal })

      return words.flatMap(({ ref, text }) =>
        ref ? [{ ref, text, page }] : [],
      )
    }),
  )
  signal.throwIfAborted()
  const printed = tokens.flat()
  const groups = Object.groupBy(printed, (word) => getAayahReference(word.ref))

  const incomplete = required.find(
    (ref) =>
      !groups[ref]?.length ||
      groups[ref]?.some((word, i) => word.ref !== `${ref}:${i + 1}`),
  )
  if (incomplete) {
    const error = new Error('Incomplete aayah.')

    attempt.fail(
      'references',
      error,
      groups[incomplete]?.length ? 'discontinuous-references' : 'missing-group',
    )

    throw error
  }

  const spansByRef = new Map(
    required.map((ref) => [ref, findSpans(groups[ref] ?? [])]),
  )

  const evidence = data.matches.map(({ ref, context }, index) => {
    const field = `data.matches.${index}`

    if (!interval.has(ref))
      throw new CaptureInputError(`${field}.ref · Outside the search interval.`)

    const words = groups[ref] ?? []
    const [excerpt, another] = getContextSpans(words, context)
    const candidates = spansByRef.get(ref) ?? []

    if (!excerpt && candidates.length)
      throw new CaptureInputError(
        `${field}.context · Check the spelling and order of the words against this aayah.`,
      )

    const [span, repeat] = candidates.filter((span) =>
      span.every((word) => excerpt?.includes(word)),
    )

    if (repeat && data.queries)
      throw new CaptureInputError(
        `${field}.context · Include only one matching phrase.`,
      )

    if (another || repeat)
      throw new CaptureInputError(
        `${field}.context · Use a wider context to identify one match.`,
      )

    if (!span || !excerpt)
      throw new CaptureInputError(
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
    throw new CaptureInputError(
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
