import { createEditionSource } from '../src/features/mushaf/edition-source'
import { getChapters } from '../src/features/quran/quran-api'
import type {
  Comparison,
  Explanation,
} from '../src/features/study/qaf-comparison'
import {
  getAayahReference,
  getPassagePages,
} from '../src/features/study/study-mushaf-location'
import { confirmPassages } from '../src/features/study/study-passages'

export function normalizeExcerpt(text: string) {
  return text
    .replace(/[۞۩ۥۦ]/gu, '')
    .replaceAll('ٱ', 'ا')
    .replace(/[\p{M}ـ]/gu, '')
    .trim()
}

async function loadPassage(
  reference: string,
  source: ReturnType<typeof createEditionSource>,
  catalogue: ReturnType<typeof getChapters>,
  signal: AbortSignal,
) {
  const [passage] = await confirmPassages(reference, signal, catalogue)
  if (!passage) throw new Error('Missing passage.')

  const pages = await getPassagePages(source, passage, signal)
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
  )
    throw new Error('Incomplete aayah.')

  return { passage, words }
}

type Passage = Awaited<ReturnType<typeof loadPassage>>

export function getExcerptSpans(words: Passage['words'], text: string) {
  const terms = normalizeExcerpt(text).split(/\s+/u)

  return words.flatMap((_, offset) =>
    terms.every(
      (term, i) =>
        term && term === normalizeExcerpt(words[offset + i]?.text ?? ''),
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
    throw new Error(`${field} · The excerpt occurs here. Check both aayahs.`)

  if (excerpt === null) return null

  if (spans.length > 1)
    throw new Error(`${field} · Use a wider excerpt to identify one match.`)

  const [span] = spans

  if (!span)
    throw new Error(`${field} · Use consecutive whole words from this aayah.`)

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
  edition: Parameters<typeof createEditionSource>[0],
  signal: AbortSignal,
) {
  const { passage, words } = await loadPassage(
    data.ref,
    createEditionSource(edition),
    getChapters(signal),
    signal,
  )
  const spans = getExcerptSpans(words, data.phrase).map(describeSpan)
  const [first] = spans

  if (!first)
    throw new Error(
      'data.phrase · Use consecutive whole words from this aayah.',
    )

  const location = {
    edition,
    page: first.page,
    occurrence:
      spans.length === 1 ? Number(first.start.split(':')[2]) : undefined,
  }

  return { spans, passages: [{ ...passage, location }] }
}

export async function verifyComparison(
  { data }: Comparison,
  edition: Parameters<typeof createEditionSource>[0],
  signal: AbortSignal,
) {
  const source = createEditionSource(edition)
  const catalogue = getChapters(signal)

  async function resolve(side: 'left' | 'right') {
    try {
      return await loadPassage(data[side], source, catalogue, signal)
    } catch (error) {
      signal.throwIfAborted()
      const reason =
        error instanceof RangeError
          ? error.message
          : `Could not load ${data[side]}. Try again.`

      throw new Error(`data.${side} · ${reason}`)
    }
  }

  const [left, right] = await Promise.all([resolve('left'), resolve('right')])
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
        edition,
        page: match.page,
        occurrence: Number(match.start.split(':')[2]),
      },
    }
  }

  return { matches, passages: [locate(left, 'left'), locate(right, 'right')] }
}
