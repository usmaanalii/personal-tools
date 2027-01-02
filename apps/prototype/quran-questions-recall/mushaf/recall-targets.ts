import { acquirePage } from '@prototype/src/features/mushaf/mushaf-resources'
import type { MushafSource } from '@prototype/src/features/mushaf/mushaf-source'
import type {
  SavedComparison,
  SavedExplanation,
  SavedOccurrences,
} from '@prototype/src/features/study/qaf-comparison'
import {
  getAayahReference,
  getReferencedWords,
  getStudyPassageWord,
} from '@prototype/src/features/study/study-mushaf-location'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { occurrenceMatcher } from '../verify-occurrences'
import { openingWordLimit } from '../verify-sequence'
import {
  getExcerptSpans,
  matchExcerpt,
  normalizeExcerpt,
} from '@prototype/src/features/study/verify-comparison'

export function getOccurrenceTargets(
  saved: SavedOccurrences,
  words: Parameters<typeof getExcerptSpans>[0],
  reference: string,
) {
  const hits = saved.hits.filter(
    (hit) => getAayahReference(hit.start) === reference,
  )
  const spans = occurrenceMatcher(saved.entry.data)(words)
  const refs = hits.flatMap((hit) => {
    const span = spans.find(([word]) => word?.ref === hit.start)

    if (
      !span ||
      span[0]?.page !== hit.page ||
      span.at(-1)?.ref !== hit.end ||
      span.map((word) => word.text).join(' ') !== hit.text
    )
      throw new Error('Disputed occurrence')

    return span.map((word) => word.ref)
  })

  if (
    !refs.length ||
    (saved.entry.data.coverage === 'complete' && spans.length !== hits.length)
  )
    throw new Error('Incomplete occurrences')

  return { refs, phrase: refs }
}

export function getExplanationTargets(
  saved: SavedExplanation,
  words: Parameters<typeof getExcerptSpans>[0],
) {
  const spans = getExcerptSpans(words, saved.entry.data.phrase)

  if (
    !spans.length ||
    saved.spans.length !== spans.length ||
    spans.some((span, index) => {
      const match = saved.spans[index]

      return (
        !match ||
        match.page !== span[0]?.page ||
        match.start !== span[0]?.ref ||
        match.end !== span.at(-1)?.ref ||
        match.text !== span.map((word) => word.text).join(' ')
      )
    })
  )
    throw new Error('Disputed phrase')

  const refs = [...spans, ...getExcerptSpans(words, saved.entry.recall.reveal)]
    .flat()
    .map((word) => word.ref)

  return {
    refs: [...new Set(refs)],
    phrase: spans[0]?.map((word) => word.ref) ?? [],
  }
}

export function exposesAnswer(
  text: string,
  words: readonly { readonly text: string }[],
  answers: readonly string[],
) {
  const normalized = normalizeExcerpt(text).toLowerCase()
  const terms = normalized.split(/[^\p{L}\p{N}]+/u)

  return (
    words.some((word) => terms.includes(normalizeExcerpt(word.text))) ||
    answers.some((answer) =>
      normalized.includes(normalizeExcerpt(answer).toLowerCase()),
    )
  )
}

export function exposesOccurrence(saved: SavedOccurrences) {
  const { prompt, reveal } = saved.entry.recall
  return exposesAnswer(
    prompt,
    saved.hits.flatMap((hit) => hit.text.split(' ').map((text) => ({ text }))),
    [reveal],
  )
}

export function getComparisonMatch(
  comparison: SavedComparison,
  reference: string,
) {
  const side = reference === comparison.entry.data.left ? 'left' : 'right'

  return comparison.matches.find((pair) => pair[side])?.[side]
}

export async function getRecallTargets(
  { entry, matches }: SavedComparison,
  passages: StudyQuestion['passages'],
  source: MushafSource,
  questions?: readonly StudyQuestion[],
) {
  async function verifySide(side: 'left' | 'right') {
    const reference = entry.data[side]
    const passage = passages?.find(
      ({ surah, start }) => `${surah}:${start}` === reference,
    )
    const first = matches.find((pair) => pair[side])?.[side]

    if (
      !first ||
      passage?.location?.edition !== source.edition ||
      passage.location.page !== first.page ||
      getStudyPassageWord(passage) !== first.start ||
      matches.length !== entry.data.differences.length
    )
      throw new Error('Unresolved passage')

    const lease = acquirePage(first.page, source, false)

    try {
      const page = await lease.ready

      if (!page) throw new Error('Missing page')

      const printed = getReferencedWords(page)
      const words = printed
        .filter(({ ref }) => getAayahReference(ref) === reference)
        .map((word) => ({ ...word, page: page.number }))

      const matched = entry.data.differences.flatMap((pair, index) => {
        const other = side === 'left' ? pair.right : pair.left
        const actual = matchExcerpt(
          { passage, words },
          pair[side],
          other,
          reference,
        )
        const saved = matches[index]?.[side]

        if (
          actual?.text !== saved?.text ||
          actual?.start !== saved?.start ||
          actual?.end !== saved?.end ||
          actual?.page !== saved?.page
        )
          throw new Error('Disputed excerpt')

        if (!actual) return []

        const start = words.findIndex(({ ref }) => ref === actual.start)
        const end = words.findIndex(({ ref }) => ref === actual.end)

        return words.slice(start, end + 1).map(({ ref }) => ref)
      })

      const answer = getExcerptSpans(words, entry.recall.reveal).flat()

      const explanations =
        questions?.flatMap((question) => {
          const saved = question.capture_details?.explanation

          return saved?.entry.data.ref === reference ? [saved] : []
        }) ?? []
      const destinations = new Set(
        questions?.flatMap(
          (question) =>
            question.capture_details?.sequence?.entry.data.steps.map(
              ({ to }) => to,
            ) ?? [],
        ),
      )
      const openings = printed.filter(
        ({ ref }) =>
          destinations.has(getAayahReference(ref)) &&
          Number(ref.split(':')[2]) <= openingWordLimit,
      )
      const pending = [
        ...explanations.flatMap(
          (saved) => getExplanationTargets(saved, words).refs,
        ),
        ...openings.map(({ ref }) => ref),
      ]
      const answers = explanations.map((saved) => saved.entry.recall.reveal)
      const blocked = exposesAnswer(
        entry.recall.reveal,
        printed.filter((word) => pending.includes(word.ref)),
        answers,
      )

      const refs = [...matched, ...answer.map(({ ref }) => ref)]
      const protectedRefs = new Set([...refs, ...pending])
      const promptBlocked = exposesAnswer(
        entry.recall.prompt,
        printed.filter((word) => protectedRefs.has(word.ref)),
        [entry.recall.reveal, ...answers],
      )

      return {
        refs,
        promptBlocked,
        pending,
        blocked,
      }
    } finally {
      lease.release()
    }
  }

  const targets = await Promise.all([verifySide('left'), verifySide('right')])
  const promptBlocked = targets.some((side) => side.promptBlocked)

  return {
    prompt: promptBlocked ? 'Recall the covered wording.' : entry.recall.prompt,
    refs: targets.flatMap((side) => side.refs),
    pending: targets.flatMap((side) => side.pending),
    blocked: targets.some((side) => side.blocked),
    promptBlocked,
  }
}
