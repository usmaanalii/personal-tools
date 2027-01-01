import type {
  Comparison,
  Explanation,
} from '../src/features/study/qaf-comparison'
import {
  getAayahReference,
  getPassagePages,
} from '../src/features/study/study-mushaf-location'
import {
  confirmPassages,
  parseStudyPassage,
} from '../src/features/study/study-passages'
import { aayahCounts } from '../src/features/mushaf/aayah-counts'
import { CaptureInputError, type ImportAttempt } from './import-attempt'

export function parseImportReference(reference: string, field: string) {
  const passage = parseStudyPassage(reference)

  if (!passage || passage.end > (aayahCounts[passage.surah - 1] ?? 0))
    throw new CaptureInputError(`${field} · Enter a valid aayah such as 17:68.`)

  return passage
}

export function normalizeExcerpt(text: string) {
  return text
    .replace(/[۞۩ۥۦ]/gu, '')
    .replaceAll('ٱ', 'ا')
    .replace(/[\p{M}ـ]/gu, '')
    .trim()
}

export async function confirmImportPassage(
  reference: string,
  attempt: ImportAttempt,
  catalogue: ReturnType<ImportAttempt['loadChapters']>,
  signal: AbortSignal,
) {
  return confirmPassages(reference, signal, catalogue).catch(
    (error: unknown) => {
      if (error instanceof RangeError && error.cause === 'missing-chapter')
        attempt.fail('references', error, 'missing-chapter')

      throw error
    },
  )
}

async function loadPassage(
  reference: string,
  attempt: ImportAttempt,
  catalogue: ReturnType<ImportAttempt['loadChapters']>,
  signal: AbortSignal,
) {
  const { source } = attempt
  const [passage] = await confirmImportPassage(
    reference,
    attempt,
    catalogue,
    signal,
  )

  if (!passage) throw new Error('Missing passage.')

  const range = getPassagePages(source, passage, signal)
  const pages = await attempt.resolveRange(range)
  const words = (
    await Promise.all(
      pages.map(async (page) => {
        const tokens = await source.loadWords(page, { signal })

        return tokens.flatMap(({ ref, text }) =>
          ref && getAayahReference(ref) === reference
            ? [{ ref, text, page }]
            : [],
        )
      }),
    )
  ).flat()

  if (
    !words.length ||
    words.some(({ ref }, index) => ref !== `${reference}:${index + 1}`)
  ) {
    const error = new Error('Incomplete aayah.')
    attempt.fail(
      'references',
      error,
      words.length ? 'discontinuous-references' : 'missing-group',
    )

    throw error
  }

  return { passage, words }
}

type Passage = Awaited<ReturnType<typeof loadPassage>>

export function getExcerptSpans(
  words: Passage['words'],
  text: string,
  matches = (term: string, source: string) => term === normalizeExcerpt(source),
) {
  const terms = normalizeExcerpt(text).split(/\s+/u)

  return words.flatMap((_, offset) =>
    terms.every(
      (term, i) => term && matches(term, words[offset + i]?.text ?? ''),
    )
      ? [words.slice(offset, offset + terms.length)]
      : [],
  )
}

export function matchExcerpt(
  { words }: Passage,
  excerpt: string | null,
  other: string | null,
  field: string,
) {
  const spans = getExcerptSpans(words, excerpt ?? other ?? '')

  if (excerpt === null && spans.length)
    throw new CaptureInputError(
      `${field} · The excerpt occurs here. Check both aayahs.`,
    )

  if (excerpt === null) return null

  if (spans.length > 1)
    throw new CaptureInputError(
      `${field} · Use a wider excerpt to identify one match.`,
    )

  const [span] = spans

  if (!span)
    throw new CaptureInputError(
      `${field} · Use consecutive whole words from this aayah.`,
    )

  return describeSpan(span)
}

export function describeSpan(span: Passage['words']) {
  const first = span[0]
  const last = span.at(-1)

  if (!first || !last) throw new Error('Excerpt not found.')

  return {
    text: span.map((word) => word.text).join(' '),
    page: first.page,
    start: first.ref,
    end: last.ref,
  }
}

export async function verifyExplanation(
  { data }: Explanation,
  attempt: ImportAttempt,
  signal: AbortSignal,
) {
  parseImportReference(data.ref, 'data.ref')

  const { passage, words } = await loadPassage(
    data.ref,
    attempt,
    attempt.loadChapters(signal),
    signal,
  )
  const spans = getExcerptSpans(words, data.phrase).map(describeSpan)
  const [first] = spans

  if (!first)
    throw new CaptureInputError(
      'data.phrase · Use consecutive whole words from this aayah.',
    )

  const location = {
    edition: attempt.source.edition,
    page: first.page,
    occurrence:
      spans.length === 1 ? Number(first.start.split(':')[2]) : undefined,
  }

  return { spans, passages: [{ ...passage, location }] }
}

export async function verifyComparison(
  { data }: Comparison,
  attempt: ImportAttempt,
  signal: AbortSignal,
) {
  parseImportReference(data.left, 'data.left')
  parseImportReference(data.right, 'data.right')

  const catalogue = attempt.loadChapters(signal)

  const [left, right] = await Promise.all([
    loadPassage(data.left, attempt, catalogue, signal),
    loadPassage(data.right, attempt, catalogue, signal),
  ])
  const matches = data.differences.map((pair, index) => ({
    left: matchExcerpt(
      left,
      pair.left,
      pair.right,
      `data.differences.${index}.left`,
    ),
    right: matchExcerpt(
      right,
      pair.right,
      pair.left,
      `data.differences.${index}.right`,
    ),
  }))

  function locate({ passage }: Passage, side: 'left' | 'right') {
    const match = matches.find((pair) => pair[side])?.[side]

    if (!match) return passage

    return {
      ...passage,
      location: {
        edition: attempt.source.edition,
        page: match.page,
        occurrence: Number(match.start.split(':')[2]),
      },
    }
  }

  return { matches, passages: [locate(left, 'left'), locate(right, 'right')] }
}
