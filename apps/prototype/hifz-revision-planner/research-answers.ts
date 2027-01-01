import { z } from 'zod'
import { startImportAttempt } from '../src/features/study/import-attempt'
import {
  comparisonSchema,
  explanationSchema,
} from '../src/features/study/qaf-comparison'
import {
  verifyComparison,
  verifyExplanation,
} from '../src/features/study/verify-comparison'
import type { BookPage } from './enrolment'
import type { CurrentMark } from './practice'

const answer = z.union([comparisonSchema, explanationSchema])

export function parseLocator(locator: string) {
  const [position, url, extra] = locator.split(' · ')
  const prefix = 'https://qaf.ai/ar/passages/'

  if (!position?.trim() || !url?.startsWith(prefix) || extra !== undefined)
    return
  if (!z.uuid().safeParse(url.slice(prefix.length)).success) return

  return { position, url }
}

function hasEvidence({ details, sources }: z.infer<typeof answer>) {
  const cited = details.filter((detail) => detail.sourceNumbers.length)

  return (
    cited.length > 0 &&
    cited.every((detail) =>
      /«[^»]*\p{Script=Arabic}[^»]*»/u.test(detail.text),
    ) &&
    sources.every(
      ({ locator }, index) =>
        parseLocator(locator) &&
        cited.some((detail) => detail.sourceNumbers.includes(index + 1)),
    )
  )
}

async function verify(
  entry: z.infer<typeof answer>,
  edition: BookPage['edition'],
  selected: readonly CurrentMark['ref'][],
  signal: AbortSignal,
) {
  const original = JSON.stringify(entry)
  const attempt = startImportAttempt(edition)

  if (entry.type === 'explanation') {
    const { spans, passages } = await verifyExplanation(entry, attempt, signal)
    const [target, ambiguous] =
      spans.length === 1
        ? spans
        : spans.filter((span) => selected.includes(span.start))

    if (ambiguous || target?.text !== entry.data.phrase) return

    return { target, passages, verified: { entry, original, spans } }
  }

  const { matches, passages } = await verifyComparison(entry, attempt, signal)
  const target = matches[0]?.left

  if (
    !target ||
    matches.some(
      (pair, index) =>
        (pair.left?.text ?? null) !== entry.data.differences[index]?.left ||
        (pair.right?.text ?? null) !== entry.data.differences[index]?.right,
    )
  )
    return

  return { target, passages, verified: { entry, original, matches } }
}

export type ResearchAnswer = NonNullable<Awaited<ReturnType<typeof verify>>>

async function checkAnswer(
  value: unknown,
  edition: BookPage['edition'],
  selected: readonly CurrentMark['ref'][],
  signal: AbortSignal,
) {
  const result = answer.safeParse(value)

  if (!result.success) return 'Check the v2 comparison or explanation format.'
  if (!hasEvidence(result.data))
    return 'Include a quotation, work, locator and Qaf passage link for each source.'

  try {
    const item = await verify(result.data, edition, selected, signal)

    if (!item || item.target.start !== item.target.end)
      return 'Check the wording against your edition.'
    if (!selected.includes(item.target.start))
      return 'Select the matching word in your drafts.'

    return item
  } catch {
    signal.throwIfAborted()

    return 'Check the wording and connection, then try again.'
  }
}

export async function checkAnswers(
  raw: string,
  edition: BookPage['edition'],
  selected: readonly CurrentMark['ref'][],
  signal: AbortSignal,
) {
  const value: unknown = JSON.parse(raw)
  const items: unknown[] = Array.isArray(value) ? value : [value]

  if (!items.length) throw new Error('No answers')

  return Promise.all(
    items.map(async (value, index) => ({
      number: index + 1,
      item: await checkAnswer(value, edition, selected, signal),
    })),
  )
}
