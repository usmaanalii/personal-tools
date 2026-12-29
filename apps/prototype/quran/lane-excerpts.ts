import type { LaneEntry } from '@scratch-pages/api-contracts/quran-lane'
import { getOpening } from './entry-choice'
import { getDictionaryPreview } from './use-dictionary-lookup'

export function getReadingText(text: string) {
  return text
    .replace(/\([A-Z]{1,2}(?:,\s*[A-Z][a-zA-Z]{0,3})+[,.;:]?\)/gu, '')
    .replace(/^\s*-b\d+-\s*/u, '')
}

export function getLaneOpening(entry: LaneEntry, relatedForm: boolean) {
  const text = entry.blocks
    .flatMap(({ runs }) => runs.map(({ text }) => text))
    .join('')
    .replace(/\s+/gu, ' ')
    .trim()
  const printed = relatedForm ? text.replace(/^\d+ /u, '') : text
  return printed.startsWith(entry.headword)
    ? printed.slice(entry.headword.length).trimStart()
    : printed
}

export function getLaneExcerpt(entry: LaneEntry, relatedForm: boolean) {
  const opening = getLaneOpening(entry, relatedForm)
  const reference = /^:?\s*see\s+([^―]+)/iu.exec(opening)

  if (reference?.[1]) return 'See ' + reference[1].trim()

  const gloss =
    /^, [^;]*↓ [^;]*?(\[(?:The|A|An) [^\]]+; i\. e\.\] [^;]+); syn\. /u.exec(
      opening,
    )

  if (gloss) return gloss[1] + ' …'

  const sentence =
    /^(?:\([^()]*\)|\[[^[\]]*\]|[^()[\];:―.])+\.(?= \p{Script=Arabic})/u.exec(
      opening,
    )

  if (sentence) return sentence[0] + ' …'

  const body = opening
    .replace(/^\[inf\. n\. of \d+, q\. v\. ― -b\d+- as a subst\.,\]\s+/u, '')
    .replace(
      /^, \([A-Za-z, ]+\) with the [^;:―]+: \([A-Za-z, ]+:\) (?=it is )/u,
      '',
    )
    .replace(
      /^(?:, \([A-Za-z, ]+\) (?:and |or )[\p{Script=Arabic}\p{M} ]+)+, \([A-Za-z, ]+\) (?=He |It |She |They )/u,
      '',
    )

  if (body === opening && getDictionaryPreview(opening) === opening)
    return undefined

  const passage = getReadingText(body).replace(
    /\((?:S|K|TA|Msb|Mughnee)[,;:.]?\) /gu,
    '',
  )
  const clause = /^(?:\([^()]*\)|\[[^[\]]*\]|[^()[\];:―])+(?=[;:―])/u
    .exec(passage)?.[0]
    .trim()

  if (!clause || getDictionaryPreview(clause) !== clause) return undefined

  return clause + ' …'
}

export function getRelatedGloss(entry: LaneEntry) {
  const opening = getLaneOpening(entry, true)

  if (!/^, aor\./u.test(opening))
    return getLaneExcerpt(entry, true) ?? getReadingText(opening)

  const first = entry.blocks
    .flatMap((block) => block.runs)
    .find((run) => run.emphasis && /^[A-Z]/u.test(run.text.trim()))

  if (!first) return getReadingText(opening)

  const start = opening.indexOf(first.text.trim().replace(/\s+/gu, ' '))

  if (start < 0) return getReadingText(opening)

  return `${opening.slice(start).split(';')[0]} …`
}

export function getContinuation(entry: LaneEntry, excerpt: string) {
  const opening = getLaneOpening(entry, false)
  const prefix = excerpt.replace(/ …$/u, '')
  const start = opening.indexOf(prefix)

  if (start < 0) return

  const rest = opening.slice(start + prefix.length).replace(/^[:;]?\s*/u, '')
  const text = rest.split(/[;―]/u)[0]?.trim()

  if (!text) return

  return getOpening(`${text} …`, 90)
}
